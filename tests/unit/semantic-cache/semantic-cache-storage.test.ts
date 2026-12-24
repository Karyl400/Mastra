import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { readFileSync } from 'node:fs';

import * as schema from '../../../src/infrastructure/database/schema';
import { semanticCache } from '../../../src/infrastructure/database/schema';
import type {
  CachedAnswer,
  SemanticCacheRepository,
} from '../../../src/features/semantic-cache/domain/ports/semantic-cache.repository';
import { DrizzleSemanticCacheRepository } from '../../../src/features/semantic-cache/infrastructure/repositories/drizzle-semantic-cache.repository';
import { InMemorySemanticCacheRepository } from '../../../src/features/semantic-cache/infrastructure/repositories/in-memory-semantic-cache.repository';

const NOW = new Date('2026-12-24T10:00:00Z');
const row = (id: string, over: Partial<CachedAnswer> = {}): CachedAnswer => ({
  id,
  scope: 's1',
  question: 'Q',
  embedding: [0.5, -0.25, 1],
  answer: 'A',
  hits: 0,
  expiresAt: new Date('2027-01-01'),
  ...over,
});

function contract(make: () => Promise<SemanticCacheRepository>) {
  it('relit le vecteur à l’identique, filtre par portée et expiration', async () => {
    const repo = await make();
    await repo.save(row('a'));
    await repo.save(row('b', { scope: 's2' }));
    await repo.save(row('c', { expiresAt: new Date('2026-12-01') }));
    const found = await repo.findByScope('s1', NOW);
    expect(found.map((e) => e.id)).toEqual(['a']);
    expect(found[0]?.embedding).toEqual([0.5, -0.25, 1]);
  });
  it('compte les usages', async () => {
    const repo = await make();
    await repo.save(row('a'));
    await repo.recordHit('a');
    await repo.recordHit('a');
    expect((await repo.findByScope('s1', NOW))[0]?.hits).toBe(2);
  });
  it('purge seulement l’expiré et rend le compte', async () => {
    const repo = await make();
    await repo.save(row('a'));
    await repo.save(row('c', { expiresAt: new Date('2026-12-01') }));
    expect(await repo.pruneExpired(NOW)).toBe(1);
    expect((await repo.findByScope('s1', NOW)).map((e) => e.id)).toEqual(['a']);
  });
}

describe('dépôt en mémoire', () => contract(async () => new InMemorySemanticCacheRepository()));

describe('dépôt Drizzle (base libsql réelle)', () => {
  let client: Client;
  beforeEach(async () => {
    client = createClient({ url: ':memory:' });
    for (const statement of readFileSync('scripts/ddl/semantic-cache.sql', 'utf8').split(';')) {
      const sql = statement.replace(/^--.*$/gm, '').trim();
      if (sql) await client.execute(sql);
    }
  });
  afterEach(() => client.close());

  it('le DDL du fichier porte toutes les colonnes de schema.ts', async () => {
    const declared = getTableConfig(semanticCache)
      .columns.map((c) => c.name)
      .sort();
    const real = (await client.execute('PRAGMA table_info(semantic_cache)')).rows
      .map((r) => String(r.name))
      .sort();
    expect(real).toEqual(declared);
  });

  contract(
    async () => new DrizzleSemanticCacheRepository(() => drizzle(client, { schema }) as never),
  );
});
