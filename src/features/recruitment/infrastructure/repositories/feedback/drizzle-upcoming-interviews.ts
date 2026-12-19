import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { getDb, type DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { sentInterview } from '../../../../../infrastructure/database/schema';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import type { UpcomingInterviewLister } from '../../../domain/ports/upcoming-interview.lister';
import { toSentInterview } from '../sent-interview-row';

export class DrizzleUpcomingInterviews implements UpcomingInterviewLister {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async listUpcomingFor(
    requesterUserId: string,
    from: Date,
    to: Date,
  ): Promise<readonly SentInterview[]> {
    const rows = await this.resolveDb()
      .select()
      .from(sentInterview)
      .where(
        and(
          eq(sentInterview.requesterUserId, requesterUserId),
          gte(sentInterview.startsAt, from),
          lt(sentInterview.startsAt, to),
        ),
      )
      .orderBy(asc(sentInterview.startsAt))
      .all();
    return rows.map(toSentInterview);
  }
}
