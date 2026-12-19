import { logger } from '../../../../../shared/logger';
import {
  FEEDBACK_RETENTION_MS,
  type InterviewFeedbackArchive,
} from '../../../domain/ports/interview-feedback.repository';

export async function pruneInterviewFeedback(
  archive: Pick<InterviewFeedbackArchive, 'pruneInterviewsBefore'>,
  now: Date = new Date(),
): Promise<number | null> {
  try {
    return await archive.pruneInterviewsBefore(new Date(now.getTime() - FEEDBACK_RETENTION_MS));
  } catch (error) {
    logger.warn('Purge des avis impossible', { error: String(error) });
    return null;
  }
}
