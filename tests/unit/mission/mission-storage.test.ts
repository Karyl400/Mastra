import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { readFileSync } from 'node:fs';

import * as schema from '../../../src/infrastructure/database/schema';
import { missions } from '../../../src/infrastructure/database/schema';
import type { Mission } from '../../../src/features/mission/domain/entities/mission';
import type {
  MissionControl,
  MissionQueue,
  MissionStore,
} from '../../../src/features/mission/domain/ports/mission.repository';
import { DrizzleMissionControl } from '../../../src/features/mission/infrastructure/repositories/drizzle-mission.control';
import { DrizzleMissionQueue } from '../../../src/features/mission/infrastructure/repositories/drizzle-mission.queue';
import { DrizzleMissionStore } from '../../../src/features/mission/infrastructure/repositories/drizzle-mission.store';
import { createInMemoryMissions } from '../../../src/features/mission/infrastructure/repositories/in-memory-mission.board';

const T0 = new Date('2026-12-24T10:00:00Z');
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
const mission = (id: string, over: Partial<Mission> = {}): Mission => ({
  id,
  requesterUserId: 'U1',
  channel: 'C1',
  threadTs: '1.1',
  goal: 'Veille',
  accessLevel: 'full',
  status: 'queued',
  result: null,
  error: null,
  cancelRequested: false,
  createdAt: at(0),
  startedAt: null,
  finishedAt: null,
  ...over,
});

interface Kit {
  store: MissionStore;
  queue: MissionQueue;
  control: MissionControl;
}

function contract(make: () => Promise<Kit>) {
  it('range, relit, liste par demandeur et compte depuis une date', async () => {
    const { store } = await make();
    await store.save(mission('a'));
    await store.save(mission('b', { requesterUserId: 'U2', createdAt: at(1) }));
    expect((await store.findById('a'))?.goal).toBe('Veille');
    expect(await store.findById('zz')).toBeNull();
    expect((await store.list({ requesterUserId: 'U1' }, 10)).map((m) => m.id)).toEqual(['a']);
    expect((await store.list({}, 10)).map((m) => m.id)).toEqual(['b', 'a']);
    expect(await store.countCreatedSince('U1', at(-1))).toBe(1);
    expect(await store.countCreatedSince('U1', at(5))).toBe(0);
  });

  it('la prise rend la plus ancienne une seule fois', async () => {
    const { store, queue } = await make();
    await store.save(mission('b', { createdAt: at(2) }));
    await store.save(mission('a', { createdAt: at(1) }));
    expect((await queue.claimNext(at(3)))?.id).toBe('a');
    expect((await queue.claimNext(at(3)))?.id).toBe('b');
    expect(await queue.claimNext(at(3))).toBeNull();
    expect((await store.findById('a'))?.status).toBe('running');
  });

  it('ne clôt qu’une mission en cours, une seule fois', async () => {
    const { store, queue } = await make();
    await store.save(mission('a'));
    expect(await queue.finish('a', { status: 'succeeded', result: 'ok' }, at(4))).toBe(false);
    await queue.claimNext(at(1));
    expect(await queue.finish('a', { status: 'succeeded', result: 'ok' }, at(4))).toBe(true);
    expect(await queue.finish('a', { status: 'failed', error: 'x' }, at(5))).toBe(false);
    const done = await store.findById('a');
    expect([done?.status, done?.result, done?.error]).toEqual(['succeeded', 'ok', null]);
  });

  it('détecte une mission active du demandeur', async () => {
    const { store, queue } = await make();
    expect(await queue.hasActive('U1')).toBe(false);
    await store.save(mission('a'));
    expect(await queue.hasActive('U1')).toBe(true);
    expect(await queue.hasActive('U2')).toBe(false);
    await queue.claimNext(at(1));
    await queue.finish('a', { status: 'cancelled' }, at(2));
    expect(await queue.hasActive('U1')).toBe(false);
  });

  it('annule directement en attente, par drapeau en cours, refuse le reste', async () => {
    const { store, queue, control } = await make();
    await store.save(mission('a'));
    await store.save(mission('b', { createdAt: at(1) }));
    expect(await control.requestCancel('a', at(2))).toBe('cancelled');
    expect((await store.findById('a'))?.status).toBe('cancelled');
    await queue.claimNext(at(2));
    expect(await control.requestCancel('b', at(3))).toBe('requested');
    expect(await queue.isCancelRequested('b')).toBe(true);
    expect(await control.requestCancel('a', at(3))).toBe('not_active');
    expect(await control.requestCancel('zz', at(3))).toBe('not_found');
  });

  it('fait échouer les missions en cours trop anciennes', async () => {
    const { store, queue, control } = await make();
    await store.save(mission('a'));
    await store.save(mission('b', { createdAt: at(1) }));
    await queue.claimNext(at(1));
    await queue.claimNext(at(20));
    const failed = await control.failStale(at(10), at(30));
    expect(failed.map((m) => m.id)).toEqual(['a']);
    expect((await store.findById('a'))?.status).toBe('failed');
    expect((await store.findById('b'))?.status).toBe('running');
  });
}

describe('dépôts en mémoire', () => contract(async () => createInMemoryMissions()));

describe('dépôts Drizzle (base libsql réelle)', () => {
  let client: Client;
  beforeEach(async () => {
    client = createClient({ url: ':memory:' });
    for (const statement of readFileSync('scripts/ddl/missions.sql', 'utf8').split(';')) {
      const sql = statement.replace(/^--.*$/gm, '').trim();
      if (sql) await client.execute(sql);
    }
  });
  afterEach(() => client.close());

  it('le DDL du fichier porte toutes les colonnes de schema.ts', async () => {
    const declared = getTableConfig(missions)
      .columns.map((c) => c.name)
      .sort();
    const real = (await client.execute('PRAGMA table_info(missions)')).rows
      .map((r) => String(r.name))
      .sort();
    expect(real).toEqual(declared);
  });

  contract(async () => {
    const db = () => drizzle(client, { schema }) as never;
    return {
      store: new DrizzleMissionStore(db),
      queue: new DrizzleMissionQueue(db),
      control: new DrizzleMissionControl(db),
    };
  });
});
