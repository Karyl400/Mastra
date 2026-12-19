import type {
  InterviewFeedback,
  InterviewFeedbackRepository,
  NewInterviewFeedback,
} from '../../../domain/ports/interview-feedback.repository';

export class InMemoryInterviewFeedbackRepository implements InterviewFeedbackRepository {
  readonly rows = new Map<string, InterviewFeedback>();

  async claim(input: NewInterviewFeedback): Promise<boolean> {
    if (this.rows.has(input.id)) {
      return false;
    }
    this.rows.set(input.id, { ...input, status: 'asked', opinion: null, answeredAt: null });
    return true;
  }

  async release(id: string): Promise<void> {
    this.rows.delete(id);
  }

  async findAskedFor(requesterUserId: string): Promise<InterviewFeedback | null> {
    const asked = [...this.rows.values()]
      .filter((row) => row.requesterUserId === requesterUserId && row.status === 'asked')
      .sort((a, b) => a.askedAt.getTime() - b.askedAt.getTime());
    return asked[0] ?? null;
  }

  async answer(
    id: string,
    status: 'answered' | 'declined',
    opinion: string | null,
    at: Date,
  ): Promise<number> {
    const row = this.rows.get(id);
    if (!row || row.status !== 'asked') {
      return 0;
    }
    this.rows.set(id, { ...row, status, opinion, answeredAt: at });
    return 1;
  }
}
