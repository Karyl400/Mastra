import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { InMemorySentInterviewRepository } from '../in-memory-sent-interview.repository';

export class InMemoryInterviewLedger
  extends InMemorySentInterviewRepository
  implements EndedInterviewReader
{
  async listStartedBetween(from: Date, to: Date): Promise<readonly SentInterview[]> {
    return [...this.rows.values()]
      .filter(
        (row) =>
          row.requesterUserId &&
          row.startsAt.getTime() >= from.getTime() &&
          row.startsAt.getTime() < to.getTime(),
      )
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }
}
