import type { InterviewFeedbackRow } from '../../../../../infrastructure/database/schema';
import type {
  FeedbackStatus,
  InterviewFeedback,
} from '../../../domain/ports/interview-feedback.repository';

export function toInterviewFeedback(row: InterviewFeedbackRow): InterviewFeedback {
  return { ...row, status: row.status as FeedbackStatus };
}
