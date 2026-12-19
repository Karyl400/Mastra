import { matchesName } from '../../../../../shared/name-matching';
import type {
  InterviewFeedback,
  InterviewFeedbackArchive,
} from '../../../domain/ports/interview-feedback.repository';

export class InMemoryInterviewFeedbackArchive implements InterviewFeedbackArchive {
  constructor(private readonly rows: Map<string, InterviewFeedback>) {}

  async findByCandidateName(name: string): Promise<readonly InterviewFeedback[]> {
    return [...this.rows.values()]
      .filter((row) => row.status !== 'asked' && matchesName(name, [row.candidateName]))
      .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
  }

  async pruneInterviewsBefore(cutoff: Date): Promise<number> {
    let removed = 0;
    for (const [id, row] of this.rows) {
      if (row.startsAt.getTime() < cutoff.getTime()) {
        this.rows.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}
