import type { PendingInterviewEmailRepository } from '../../domain/ports/pending-email.repository';
import type { SentInterviewRepository } from '../../domain/ports/sent-interview.repository';
import { prunePendingEmails } from './prune-pending-emails';
import { pruneSentInterviews } from './prune-sent-interviews';

export interface CandidateRecordsPruned {
  readonly pending: number | null;
  readonly interviews: number | null;
}

export async function pruneCandidateRecords(
  records: PendingInterviewEmailRepository & SentInterviewRepository,
  now: Date = new Date(),
): Promise<CandidateRecordsPruned> {
  return {
    pending: await prunePendingEmails(records, now),
    interviews: await pruneSentInterviews(records, now),
  };
}
