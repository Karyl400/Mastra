import { and, asc, eq, gte, isNotNull, isNull, lt } from 'drizzle-orm';
import { sentInterview } from '../../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../../shared/rows-affected';
import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type { InterviewReminderStore } from '../../../domain/ports/interview-reminder.repository';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { DrizzleSentInterviewRepository } from '../drizzle-sent-interview.repository';
import { normalizeEmail, toSentInterview } from '../sent-interview-row';

export class DrizzleInterviewLedger
  extends DrizzleSentInterviewRepository
  implements EndedInterviewReader, InterviewReminderStore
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

  async listUpcomingBetween(from: Date, to: Date): Promise<readonly SentInterview[]> {
    const rows = await this.resolveDb()
      .select()
      .from(sentInterview)
      .where(
        and(
          gte(sentInterview.startsAt, from),
          lt(sentInterview.startsAt, to),
          eq(sentInterview.reminderWanted, true),
          isNull(sentInterview.remindedAt),
        ),
      )
      .orderBy(asc(sentInterview.startsAt))
      .all();
    return rows.map(toSentInterview);
  }

  async claimReminder(to: string, startsAt: Date, at: Date): Promise<boolean> {
    const result = await this.resolveDb()
      .update(sentInterview)
      .set({ remindedAt: at })
      .where(this.pendingReminderOf(to, startsAt));
    return affectedRowsOrThrow(result, 'la prise d’un rappel de candidat') > 0;
  }

  async releaseReminder(to: string, startsAt: Date): Promise<void> {
    await this.resolveDb()
      .update(sentInterview)
      .set({ remindedAt: null })
      .where(
        and(eq(sentInterview.toEmail, normalizeEmail(to)), eq(sentInterview.startsAt, startsAt)),
      );
  }

  private pendingReminderOf(to: string, startsAt: Date) {
    return and(
      eq(sentInterview.toEmail, normalizeEmail(to)),
      eq(sentInterview.startsAt, startsAt),
      eq(sentInterview.reminderWanted, true),
      isNull(sentInterview.remindedAt),
    );
  }
}
