import type { DatabaseInstance } from '../../../../infrastructure/database/connection';
import type {
  SentInterview,
  SentInterviewRepository,
} from '../../domain/ports/sent-interview.repository';
import { DrizzlePendingInterviewEmailRepository } from './drizzle-pending-email.repository';
import { DrizzleSentInterviewRepository } from './drizzle-sent-interview.repository';

export class DrizzleInterviewRecords
  extends DrizzlePendingInterviewEmailRepository
  implements SentInterviewRepository
{
  private readonly sent: DrizzleSentInterviewRepository;

  constructor(resolveDb?: () => DatabaseInstance) {
    super(resolveDb);
    this.sent = new DrizzleSentInterviewRepository(resolveDb);
  }

  record(interview: SentInterview): Promise<void> {
    return this.sent.record(interview);
  }

  findUpcomingByEmail(to: string, now: Date): Promise<SentInterview | null> {
    return this.sent.findUpcomingByEmail(to, now);
  }

  forget(to: string, startsAt: Date): Promise<number> {
    return this.sent.forget(to, startsAt);
  }

  pruneEndedBefore(cutoff: Date): Promise<number> {
    return this.sent.pruneEndedBefore(cutoff);
  }
}
