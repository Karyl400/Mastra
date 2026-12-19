import type { DatabaseInstance } from '../../../../../infrastructure/database/connection';
import type {
  InterviewFeedback,
  InterviewFeedbackRepository,
  NewInterviewFeedback,
} from '../../../domain/ports/interview-feedback.repository';
import { DrizzleInterviewFeedbackRepository } from './drizzle-interview-feedback.repository';
import { DrizzleInterviewRecords } from '../drizzle-interview-records';

export class DrizzleRecordsWithFeedback
  extends DrizzleInterviewRecords
  implements InterviewFeedbackRepository
{
  private readonly feedbackStore: DrizzleInterviewFeedbackRepository;

  constructor(resolveDb?: () => DatabaseInstance) {
    super(resolveDb);
    this.feedbackStore = new DrizzleInterviewFeedbackRepository(resolveDb);
  }

  claim(input: NewInterviewFeedback): Promise<boolean> {
    return this.feedbackStore.claim(input);
  }

  release(id: string): Promise<void> {
    return this.feedbackStore.release(id);
  }

  findAskedFor(requesterUserId: string): Promise<InterviewFeedback | null> {
    return this.feedbackStore.findAskedFor(requesterUserId);
  }

  answer(
    id: string,
    status: 'answered' | 'declined',
    opinion: string | null,
    at: Date,
  ): Promise<number> {
    return this.feedbackStore.answer(id, status, opinion, at);
  }
}
