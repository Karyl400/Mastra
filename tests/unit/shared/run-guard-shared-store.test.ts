import { readFileSync } from 'node:fs';

import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { afterEach, describe, expect, it } from 'vitest';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleRunKeyStore } from '../../../src/infrastructure/idempotency/drizzle-run-key-store';
import { makeRunGuard } from '../../../src/shared/idempotency/guard';
import { setRunKeyStore, type RunKeyStore } from '../../../src/shared/idempotency/run-key-store';

const DDL = readFileSync('scripts/ddl/tool-run-keys.sql', 'utf8');

let client: Client | null = null;

async function realStore(): Promise<DrizzleRunKeyStore> {
  client = createClient({ url: ':memory:' });
  await client.executeMultiple(DDL);
  return new DrizzleRunKeyStore(() => drizzle(client!, { schema }));
}

const KEY = '1787323636.317000\u0000sendNotification\u0000emp-1';

afterEach(() => {
  setRunKeyStore(undefined);
  client?.close();
  client = null;
});

describe('garde anti-doublon partagée entre instances', () => {
  it("une seconde instance voit l'effet déjà produit par la première", async () => {
    setRunKeyStore(await realStore());
    const first = makeRunGuard();
    const second = makeRunGuard();

    await first.remember(KEY, { status: 'sent', id: 'n-1' });

    expect(await second.get(KEY)).toEqual({ status: 'sent', id: 'n-1' });
  });

  it('une entrée expirée ne bloque plus, et elle est purgée à la prochaine écriture', async () => {
    let at = 1_000_000;
    setRunKeyStore(await realStore());
    await makeRunGuard(() => at).remember(KEY, true);

    at += 10 * 60 * 1000;
    expect(await makeRunGuard(() => at).get(KEY)).toBeUndefined();

    await makeRunGuard(() => at).remember('autre clé', true);
    const rows = await client!.execute('SELECT COUNT(*) AS n FROM tool_run_keys');
    expect(Number(rows.rows[0]?.n)).toBe(1);
  });

  it('la clé est stockée sous empreinte, jamais en clair', async () => {
    setRunKeyStore(await realStore());
    await makeRunGuard().remember(KEY, true);

    const rows = await client!.execute('SELECT key FROM tool_run_keys');
    expect(String(rows.rows[0]?.key)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('sans registre, ou registre en panne, la garde reste locale et ne lève pas', async () => {
    const broken: RunKeyStore = {
      find: () => Promise.reject(new Error('no such table: tool_run_keys')),
      save: () => Promise.reject(new Error('no such table: tool_run_keys')),
    };
    setRunKeyStore(broken);
    const guard = makeRunGuard();

    await expect(guard.remember(KEY, true)).resolves.toBeUndefined();
    expect(await guard.get(KEY)).toBe(true);
    expect(await makeRunGuard().get(KEY)).toBeUndefined();
  });

  it('le câblage de production pose le registre en base', () => {
    const wiring = readFileSync('src/mastra/runtime-dependencies.ts', 'utf8');
    expect(wiring).toContain('setRunKeyStore(new DrizzleRunKeyStore())');
  });
});
