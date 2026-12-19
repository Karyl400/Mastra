import { and, asc, eq, gt, lt } from 'drizzle-orm';
import { affectedRowsOrFallback, affectedRowsOrThrow } from '../../../../shared/rows-affected';
import { logger } from '../../../../shared/logger';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { sentInterview } from '../../../../infrastructure/database/schema';
import { normalizeEmail as normalize, toSentInterview } from './sent-interview-row';
import type {
  SentInterview,
  SentInterviewRepository,
} from '../../domain/ports/sent-interview.repository';

export class DrizzleSentInterviewRepository implements SentInterviewRepository {
  constructor(protected readonly resolveDb: () => DatabaseInstance = getDb) {}

  async record(interview: SentInterview): Promise<void> {
    const values = {
      toEmail: normalize(interview.to),
      startsAt: interview.startsAt,
      candidateName: interview.candidateName ?? null,
      position: interview.position ?? null,
      location: interview.location ?? null,
      sentAt: interview.sentAt,
      requesterUserId: interview.requesterUserId ?? null,
      reminderWanted: interview.reminderWanted ?? false,
      calendarEventId: interview.calendarEventId ?? null,
    };

    await this.resolveDb()
      .insert(sentInterview)
      .values(values)
      .onConflictDoUpdate({ target: [sentInterview.toEmail, sentInterview.startsAt], set: values });
  }

  async findUpcomingByEmail(to: string, now: Date): Promise<SentInterview | null> {
    const row = await this.resolveDb()
      .select()
      .from(sentInterview)
      .where(and(eq(sentInterview.toEmail, normalize(to)), gt(sentInterview.startsAt, now)))
      .orderBy(asc(sentInterview.startsAt))
      .get();

    return row ? toSentInterview(row) : null;
  }

  async forget(to: string, startsAt: Date): Promise<number> {
    const result = await this.resolveDb()
      .delete(sentInterview)
      .where(and(eq(sentInterview.toEmail, normalize(to)), eq(sentInterview.startsAt, startsAt)));

    return affectedRowsOrFallback(result, 'l’oubli d’un entretien envoyé', 0, (message) =>
      logger.error(message),
    );
  }

  async pruneEndedBefore(cutoff: Date): Promise<number> {
    const result = await this.resolveDb()
      .delete(sentInterview)
      .where(lt(sentInterview.startsAt, cutoff));

    return affectedRowsOrThrow(result, 'la purge des entretiens envoyés');
  }
}
