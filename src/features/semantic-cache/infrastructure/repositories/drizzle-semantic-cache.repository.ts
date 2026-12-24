import { and, eq, gt, lte, sql } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { semanticCache } from '../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../shared/rows-affected';
import type {
  CachedAnswer,
  SemanticCacheRepository,
} from '../../domain/ports/semantic-cache.repository';
import { toCacheRow, toCachedAnswer } from './semantic-cache.mapper';

export class DrizzleSemanticCacheRepository implements SemanticCacheRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async save(entry: CachedAnswer): Promise<void> {
    await this.resolveDb().insert(semanticCache).values(toCacheRow(entry));
  }

  async findByScope(scope: string, now: Date): Promise<CachedAnswer[]> {
    const rows = await this.resolveDb()
      .select()
      .from(semanticCache)
      .where(and(eq(semanticCache.scope, scope), gt(semanticCache.expiresAt, now)));
    return rows.map(toCachedAnswer);
  }

  async recordHit(id: string): Promise<void> {
    await this.resolveDb()
      .update(semanticCache)
      .set({ hits: sql`${semanticCache.hits} + 1` })
      .where(eq(semanticCache.id, id));
  }

  async pruneExpired(now: Date): Promise<number> {
    const result = await this.resolveDb()
      .delete(semanticCache)
      .where(lte(semanticCache.expiresAt, now));
    return affectedRowsOrThrow(result, 'la purge du cache sémantique');
  }
}
