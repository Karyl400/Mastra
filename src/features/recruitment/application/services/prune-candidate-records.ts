import type { InterviewFeedbackArchive } from '../../domain/ports/interview-feedback.repository';
import type { PendingInterviewEmailRepository } from '../../domain/ports/pending-email.repository';
import type { SentInterviewRepository } from '../../domain/ports/sent-interview.repository';
import { pruneInterviewFeedback } from './feedback/prune-interview-feedback';
import { prunePendingEmails } from './prune-pending-emails';
import { pruneSentInterviews } from './prune-sent-interviews';

export interface CandidateRecordsPruned {
  readonly pending: number | null;
  readonly interviews: number | null;
  readonly feedback: number | null;
}

export async function pruneCandidateRecords(
  records: PendingInterviewEmailRepository &
    SentInterviewRepository &
    Pick<InterviewFeedbackArchive, 'pruneInterviewsBefore'>,
  now: Date = new Date(),
): Promise<CandidateRecordsPruned> {
  return {
    pending: await prunePendingEmails(records, now),
    interviews: await pruneSentInterviews(records, now),
    feedback: await pruneInterviewFeedback(records, now),
  };
}
