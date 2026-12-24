import { and, eq, gt, lte } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { attachmentChunks } from '../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../shared/rows-affected';
import type { ChunkIndexRepository, StoredChunk } from '../../domain/ports/chunk-index.repository';
import { toChunkRow, toStoredChunk } from './attachment-chunk.mapper';

export class DrizzleChunkIndexRepository implements ChunkIndexRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async saveAll(chunks: readonly StoredChunk[]): Promise<void> {
    if (chunks.length === 0) {
      return;
    }
    await this.resolveDb().insert(attachmentChunks).values(chunks.map(toChunkRow));
  }

  async findByConversation(conversationKey: string, now: Date): Promise<StoredChunk[]> {
    const rows = await this.resolveDb()
      .select()
      .from(attachmentChunks)
      .where(
        and(
          eq(attachmentChunks.conversationKey, conversationKey),
          gt(attachmentChunks.expiresAt, now),
        ),
      );
    return rows.map(toStoredChunk);
  }

  async pruneExpired(now: Date): Promise<number> {
    const result = await this.resolveDb()
      .delete(attachmentChunks)
      .where(lte(attachmentChunks.expiresAt, now));
    return affectedRowsOrThrow(result, 'la purge des passages indexés');
  }

  async forgetOwner(ownerSlackUserId: string): Promise<number> {
    const result = await this.resolveDb()
      .delete(attachmentChunks)
      .where(eq(attachmentChunks.ownerSlackUserId, ownerSlackUserId));
    return affectedRowsOrThrow(result, 'l’effacement des passages indexés');
  }
}
