import type { DatabaseInstance } from '../../../../../infrastructure/database/connection';
import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type {
  InterviewFeedback,
  InterviewFeedbackArchive,
} from '../../../domain/ports/interview-feedback.repository';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { DrizzleInterviewFeedbackArchive } from './drizzle-interview-feedback-archive';
import { DrizzleInterviewLedger } from './drizzle-interview-ledger';
import { DrizzleRecordsWithFeedback } from './drizzle-records-with-feedback';

export class DrizzleRecruitmentRecords
  extends DrizzleRecordsWithFeedback
  implements InterviewFeedbackArchive, EndedInterviewReader
{
  private readonly archiveStore: DrizzleInterviewFeedbackArchive;
  private readonly ledger: DrizzleInterviewLedger;

  constructor(resolveDb?: () => DatabaseInstance) {
    super(resolveDb);
    this.archiveStore = new DrizzleInterviewFeedbackArchive(resolveDb);
    this.ledger = new DrizzleInterviewLedger(resolveDb);
  }

  findByCandidateName(name: string): Promise<readonly InterviewFeedback[]> {
    return this.archiveStore.findByCandidateName(name);
  }

  pruneInterviewsBefore(cutoff: Date): Promise<number> {
    return this.archiveStore.pruneInterviewsBefore(cutoff);
  }

  listStartedBetween(from: Date, to: Date): Promise<readonly SentInterview[]> {
    return this.ledger.listStartedBetween(from, to);
  }
}
