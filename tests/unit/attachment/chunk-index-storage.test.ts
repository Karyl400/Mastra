import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { readFileSync } from 'node:fs';

import * as schema from '../../../src/infrastructure/database/schema';
import { attachmentChunks } from '../../../src/infrastructure/database/schema';
import type { StoredChunk } from '../../../src/features/attachment/domain/ports/chunk-index.repository';
import { DrizzleChunkIndexRepository } from '../../../src/features/attachment/infrastructure/repositories/drizzle-chunk-index.repository';
import { LocalTextEmbedder } from '../../../src/features/attachment/infrastructure/services/local-text-embedder';

const NOW = new Date('2026-12-24T10:00:00Z');
const chunk = (id: string, over: Partial<StoredChunk> = {}): StoredChunk => ({
  id,
  documentId: 'd',
  ownerSlackUserId: 'U1',
  conversationKey: 'C1',
  documentTitle: 'Doc',
  section: 'S',
  ordinal: 0,
  text: 't',
  indexed: 'Doc > S\nt',
  embedding: [0.5, -0.25, 1],
  expiresAt: new Date('2027-01-01'),
  ...over,
});

describe('DrizzleChunkIndexRepository (base libsql réelle)', () => {
  let client: Client;
  let repo: DrizzleChunkIndexRepository;
  beforeEach(async () => {
    client = createClient({ url: ':memory:' });
    for (const statement of readFileSync('scripts/ddl/attachment-chunks.sql', 'utf8').split(';')) {
      const sql = statement.replace(/^--.*$/gm, '').trim();
      if (sql) await client.execute(sql);
    }
    repo = new DrizzleChunkIndexRepository(() => drizzle(client, { schema }) as never);
  });
  afterEach(() => client.close());

  it('le DDL du fichier porte toutes les colonnes de schema.ts', async () => {
    const declared = getTableConfig(attachmentChunks)
      .columns.map((c) => c.name)
      .sort();
    const real = (await client.execute('PRAGMA table_info(attachment_chunks)')).rows
      .map((r) => String(r.name))
      .sort();
    expect(real).toEqual(declared);
  });

  it('relit le vecteur à l’identique, filtre par conversation et expiration', async () => {
    await repo.saveAll([
      chunk('a'),
      chunk('b', { conversationKey: 'C2' }),
      chunk('c', { expiresAt: new Date('2026-12-01') }),
    ]);
    const found = await repo.findByConversation('C1', NOW);
    expect(found.map((c) => c.id)).toEqual(['a']);
    expect(found[0]?.embedding).toEqual([0.5, -0.25, 1]);
  });

  it('compte ce qu’il purge et ce qu’il efface', async () => {
    await repo.saveAll([chunk('a', { expiresAt: new Date('2026-12-01') }), chunk('b')]);
    expect(await repo.pruneExpired(NOW)).toBe(1);
    expect(await repo.forgetOwner('U1')).toBe(1);
    expect(await repo.forgetOwner('U1')).toBe(0);
    await repo.saveAll([]);
  });
});

describe('LocalTextEmbedder', () => {
  it('préfixe « passage: » / « query: » et ne charge le modèle qu’une fois', async () => {
    const seen: string[][] = [];
    let loads = 0;
    const embedder = new LocalTextEmbedder(async () => {
      loads += 1;
      return async (texts) => {
        seen.push(texts);
        return { tolist: () => texts.map(() => [1, 0]) };
      };
    });
    await embedder.embed(['a']);
    await embedder.asQueryEmbedder().embed(['b']);
    expect(seen).toEqual([['passage: a'], ['query: b']]);
    expect(loads).toBe(1);
    expect(await embedder.embed([])).toEqual([]);
  });

  it('retente le chargement après un échec', async () => {
    let attempts = 0;
    const embedder = new LocalTextEmbedder(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('réseau');
      return async () => ({ tolist: () => [[1]] });
    });
    await expect(embedder.embed(['x'])).rejects.toThrow('réseau');
    await expect(embedder.embed(['x'])).resolves.toEqual([[1]]);
  });
});
