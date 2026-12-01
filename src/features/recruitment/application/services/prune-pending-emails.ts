import { logger } from '../../../../shared/logger';
import {
  PENDING_EMAIL_TTL_MS,
  type PendingInterviewEmailRepository,
} from '../../domain/ports/pending-email.repository';

export async function prunePendingEmails(
  repository: PendingInterviewEmailRepository,
  now: Date = new Date(),
): Promise<number | null> {
  try {
    return await repository.pruneOlderThan(new Date(now.getTime() - PENDING_EMAIL_TTL_MS));
  } catch (error) {
    logger.warn('Purge des préparations de candidature impossible', { error: String(error) });
    return null;
  }
}
