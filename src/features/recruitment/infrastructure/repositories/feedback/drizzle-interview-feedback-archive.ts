import { desc, lt, ne } from 'drizzle-orm';
import { matchesName } from '../../../../../shared/name-matching';
import { affectedRowsOrThrow } from '../../../../../shared/rows-affected';
import { getDb, type DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { interviewFeedback } from '../../../../../infrastructure/database/schema';
import { toInterviewFeedback } from './interview-feedback-row';
import type {
  InterviewFeedback,
  InterviewFeedbackArchive,
} from '../../../domain/ports/interview-feedback.repository';

export class DrizzleInterviewFeedbackArchive implements InterviewFeedbackArchive {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async findByCandidateName(name: string): Promise<readonly InterviewFeedback[]> {
    const rows = await this.resolveDb()
      .select()
      .from(interviewFeedback)
      .where(ne(interviewFeedback.status, 'asked'))
      .orderBy(desc(interviewFeedback.startsAt))
      .all();
    return rows.filter((row) => matchesName(name, [row.candidateName])).map(toInterviewFeedback);
  }

  async pruneInterviewsBefore(cutoff: Date): Promise<number> {
    const result = await this.resolveDb()
      .delete(interviewFeedback)
      .where(lt(interviewFeedback.startsAt, cutoff));
    return affectedRowsOrThrow(result, 'la purge des avis');
  }
}
