import { logger } from '../../../../shared/logger';
export interface ExpiringStore {
  pruneExpired(now: Date): Promise<number>;
}

export async function pruneAttachmentTexts(
  repository: ExpiringStore,
  now: Date = new Date(),
): Promise<number | null> {
  try {
    return await repository.pruneExpired(now);
  } catch (error) {
    logger.warn('Purge du texte des documents impossible', { error: String(error) });
    return null;
  }
}
