import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type { InterviewReminderStore } from '../../../domain/ports/interview-reminder.repository';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import type { UpcomingInterviewLister } from '../../../domain/ports/upcoming-interview.lister';
import { sentInterviewKey } from '../sent-interview-row';
import { InMemorySentInterviewRepository } from '../in-memory-sent-interview.repository';

export class InMemoryInterviewLedger
  extends InMemorySentInterviewRepository
  implements EndedInterviewReader, InterviewReminderStore, UpcomingInterviewLister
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

  async listUpcomingFor(
    requesterUserId: string,
    from: Date,
    to: Date,
  ): Promise<readonly SentInterview[]> {
    return [...this.rows.values()]
      .filter(
        (row) =>
          row.requesterUserId === requesterUserId &&
          row.startsAt.getTime() >= from.getTime() &&
          row.startsAt.getTime() < to.getTime(),
      )
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async listUpcomingBetween(from: Date, to: Date): Promise<readonly SentInterview[]> {
    return [...this.rows.values()]
      .filter(
        (row) =>
          row.reminderWanted &&
          !row.remindedAt &&
          row.startsAt.getTime() >= from.getTime() &&
          row.startsAt.getTime() < to.getTime(),
      )
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async claimReminder(to: string, startsAt: Date, at: Date): Promise<boolean> {
    const key = sentInterviewKey(to, startsAt);
    const row = this.rows.get(key);
    if (!row?.reminderWanted || row.remindedAt) {
      return false;
    }
    this.rows.set(key, { ...row, remindedAt: at });
    return true;
  }

  async releaseReminder(to: string, startsAt: Date): Promise<void> {
    const key = sentInterviewKey(to, startsAt);
    const row = this.rows.get(key);
    if (row) {
      this.rows.set(key, { ...row, remindedAt: null });
    }
  }
}
