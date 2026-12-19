import type {
  SentInterview,
  SentInterviewRepository,
} from '../../domain/ports/sent-interview.repository';

function keyOf(to: string, startsAt: Date): string {
  return `${to.trim().toLowerCase()}|${startsAt.getTime()}`;
}

export class InMemorySentInterviewRepository implements SentInterviewRepository {
  protected readonly rows = new Map<string, SentInterview>();

  async record(interview: SentInterview): Promise<void> {
    this.rows.set(keyOf(interview.to, interview.startsAt), interview);
  }

  async findUpcomingByEmail(to: string, now: Date): Promise<SentInterview | null> {
    const email = to.trim().toLowerCase();
    const upcoming = [...this.rows.values()]
      .filter(
        (row) => row.to.trim().toLowerCase() === email && row.startsAt.getTime() > now.getTime(),
      )
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    return upcoming[0] ?? null;
  }

  async forget(to: string, startsAt: Date): Promise<number> {
    return this.rows.delete(keyOf(to, startsAt)) ? 1 : 0;
  }

  async pruneEndedBefore(cutoff: Date): Promise<number> {
    let removed = 0;
    for (const [key, row] of this.rows) {
      if (row.startsAt.getTime() < cutoff.getTime()) {
        this.rows.delete(key);
        removed += 1;
      }
    }
    return removed;
  }
}
