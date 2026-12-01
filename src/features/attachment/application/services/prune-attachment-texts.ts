import { logger } from '../../../../shared/logger';
import type { AttachmentTextRepository } from '../../domain/ports/attachment-text.repository';

export async function pruneAttachmentTexts(
  repository: AttachmentTextRepository,
  now: Date = new Date(),
): Promise<number | null> {
  try {
    return await repository.pruneExpired(now);
  } catch (error) {
    logger.warn('Purge du texte des documents impossible', { error: String(error) });
    return null;
  }
}
