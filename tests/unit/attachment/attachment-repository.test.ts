import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

import * as schema from '../../../src/infrastructure/database/schema';
import { attachmentTexts } from '../../../src/infrastructure/database/schema';
import { DrizzleAttachmentTextRepository } from '../../../src/features/attachment/infrastructure/repositories/drizzle-attachment-text.repository';
import type { AttachmentTextRepository } from '../../../src/features/attachment/domain/ports/attachment-text.repository';

import type { AttachmentTextRecord } from '../../../src/features/attachment/domain/ports/attachment-text.repository';
import { expiryOf } from '../../../src/features/attachment/domain/services/attachment-policy';
import { InMemoryAttachmentTextRepository } from '../../../src/features/attachment/infrastructure/repositories/in-memory-attachment-text.repository';

const T0 = new Date('2026-12-01T10:00:00Z');

export const record = (over: Partial<AttachmentTextRecord> = {}): AttachmentTextRecord => ({
  id: 'a1',
  ownerSlackUserId: 'U_ME',
  conversationKey: 'D1',
  filename: 'note.md',
  kind: 'markdown',
  sha256: 'x',
  text: 'contenu',
  truncated: false,
  createdAt: T0,
  expiresAt: expiryOf(T0),
  ...over,
});

function createTableSql(): string {
  const config = getTableConfig(attachmentTexts);
  const columns = config.columns.map((column) => {
    const parts = [`"${column.name}"`, column.getSQLType()];
    parts.push(column.primary ? 'PRIMARY KEY' : 'NOT NULL');
    return parts.join(' ');
  });
  return `CREATE TABLE "${config.name}" (${columns.join(', ')})`;
}

let client: Client | null = null;

async function makeDrizzleRepo(): Promise<AttachmentTextRepository> {
  client = createClient({ url: ':memory:' });
  await client.execute(createTableSql());
  return new DrizzleAttachmentTextRepository(() => drizzle(client!, { schema }));
}

const implementations = [
  { nom: 'DrizzleAttachmentTextRepository', make: makeDrizzleRepo },
  {
    nom: 'InMemoryAttachmentTextRepository',
    make: async () => new InMemoryAttachmentTextRepository(),
  },
];

describe.each(implementations)('$nom — contrat AttachmentTextRepository', ({ make }) => {
  let repo: AttachmentTextRepository;

  beforeEach(async () => {
    repo = await make();
  });

  afterEach(() => {
    client?.close();
    client = null;
  });

  it('rend le plus récent d’une conversation, jamais celui d’une autre', async () => {
    await repo.save(record({ id: 'old', text: 'ancien' }));
    await repo.save(record({ id: 'new', createdAt: new Date(T0.getTime() + 1000), text: 'neuf' }));
    await repo.save(record({ id: 'other', conversationKey: 'D2' }));
    expect((await repo.findLatest('D1', T0))?.id).toBe('new');
    expect(await repo.findLatest('D3', T0)).toBeNull();
  });

  it('ne rend jamais une ligne expirée', async () => {
    const row = record();
    await repo.save(row);
    expect(await repo.findLatest('D1', row.expiresAt)).toBeNull();
  });

  it('pruneExpired RÉPOND PAR UN COMPTE et ne touche que l’expiré', async () => {
    await repo.save(record({ id: 'dead' }));
    await repo.save(record({ id: 'live', expiresAt: new Date(T0.getTime() + 10 ** 12) }));
    expect(await repo.pruneExpired(new Date(T0.getTime() + 10 ** 10))).toBe(1);
    expect(await repo.pruneExpired(new Date(T0.getTime() + 10 ** 10))).toBe(0);
  });

  it('forgetOwner emporte les lignes de la personne et pas celles des autres', async () => {
    await repo.save(record({ id: 'mine' }));
    await repo.save(record({ id: 'theirs', ownerSlackUserId: 'U_OTHER' }));
    expect(await repo.forgetOwner('U_ME')).toBe(1);
    expect((await repo.findLatest('D1', T0))?.id).toBe('theirs');
  });
});
