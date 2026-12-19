import { and, asc, gte, isNotNull, lt } from 'drizzle-orm';
import { sentInterview } from '../../../../../infrastructure/database/schema';
import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { DrizzleSentInterviewRepository } from '../drizzle-sent-interview.repository';
import { toSentInterview } from '../sent-interview-row';

export class DrizzleInterviewLedger
  extends DrizzleSentInterviewRepository
  implements EndedInterviewReader
{
  async listStartedBetween(from: Date, to: Date): Promise<readonly SentInterview[]> {
    const rows = await this.resolveDb()
      .select()
      .from(sentInterview)
      .where(
        and(
          gte(sentInterview.startsAt, from),
          lt(sentInterview.startsAt, to),
          isNotNull(sentInterview.requesterUserId),
        ),
      )
      .orderBy(asc(sentInterview.startsAt))
      .all();
    return rows.map(toSentInterview);
  }
}
