import { and, asc, eq } from 'drizzle-orm';
import { affectedRowsOrThrow } from '../../../../../shared/rows-affected';
import { getDb, type DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { interviewFeedback } from '../../../../../infrastructure/database/schema';
import { toInterviewFeedback } from './interview-feedback-row';
import type {
  InterviewFeedback,
  InterviewFeedbackRepository,
  NewInterviewFeedback,
} from '../../../domain/ports/interview-feedback.repository';

export class DrizzleInterviewFeedbackRepository implements InterviewFeedbackRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async claim(input: NewInterviewFeedback): Promise<boolean> {
    const result = await this.resolveDb()
      .insert(interviewFeedback)
      .values({ ...input, status: 'asked' })
      .onConflictDoNothing();
    return affectedRowsOrThrow(result, 'la prise d’une relance d’avis') > 0;
  }

  async release(id: string): Promise<void> {
    await this.resolveDb().delete(interviewFeedback).where(eq(interviewFeedback.id, id));
  }

  async findAskedFor(requesterUserId: string): Promise<InterviewFeedback | null> {
    const row = await this.resolveDb()
      .select()
      .from(interviewFeedback)
      .where(
        and(
          eq(interviewFeedback.requesterUserId, requesterUserId),
          eq(interviewFeedback.status, 'asked'),
        ),
      )
      .orderBy(asc(interviewFeedback.askedAt))
      .get();
    return row ? toInterviewFeedback(row) : null;
  }

  async answer(
    id: string,
    status: 'answered' | 'declined',
    opinion: string | null,
    at: Date,
  ): Promise<number> {
    const result = await this.resolveDb()
      .update(interviewFeedback)
      .set({ status, opinion, answeredAt: at })
      .where(and(eq(interviewFeedback.id, id), eq(interviewFeedback.status, 'asked')));
    return affectedRowsOrThrow(result, 'l’enregistrement d’un avis');
  }
}
