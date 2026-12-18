import { logger } from '../../../../shared/logger';
import {
  SENT_INTERVIEW_RETENTION_MS,
  type SentInterviewRepository,
} from '../../domain/ports/sent-interview.repository';

export async function pruneSentInterviews(
  repository: SentInterviewRepository,
  now: Date = new Date(),
): Promise<number | null> {
  try {
    return await repository.pruneEndedBefore(new Date(now.getTime() - SENT_INTERVIEW_RETENTION_MS));
  } catch (error) {
    logger.warn('Purge des entretiens envoyés impossible', { error: String(error) });
    return null;
  }
}
