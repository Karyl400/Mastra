import { pruneAttachmentTexts } from '../../features/attachment/application/services/prune-attachment-texts';
import { DrizzleAttachmentTextRepository } from '../../features/attachment/infrastructure/repositories/drizzle-attachment-text.repository';
import { DrizzleChunkIndexRepository } from '../../features/attachment/infrastructure/repositories/drizzle-chunk-index.repository';
import { semanticCacheMode } from '../../features/semantic-cache/domain/services/cache-policy';
import { DrizzleSemanticCacheRepository } from '../../features/semantic-cache/infrastructure/repositories/drizzle-semantic-cache.repository';
import { logger } from '../../shared/logger';
import { documentEmbeddingsOn } from '../../mastra/passage-wiring';

export async function sweepAttachments(): Promise<number | null> {
  const texts = await pruneAttachmentTexts(new DrizzleAttachmentTextRepository());
  if (documentEmbeddingsOn()) {
    await pruneAttachmentTexts(new DrizzleChunkIndexRepository());
  }
  if (semanticCacheMode() !== 'off') {
    await new DrizzleSemanticCacheRepository()
      .pruneExpired(new Date())
      .catch((error: unknown) => logger.warn('Purge du cache sémantique abandonnée', { error }));
  }
  return texts;
}
