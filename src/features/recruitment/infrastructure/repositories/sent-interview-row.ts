import type { SentInterviewRow } from '../../../../infrastructure/database/schema';
import type { SentInterview } from '../../domain/ports/sent-interview.repository';

export function normalizeEmail(to: string): string {
  return to.trim().toLowerCase();
}

export function toSentInterview(row: SentInterviewRow): SentInterview {
  return {
    to: row.toEmail,
    candidateName: row.candidateName,
    startsAt: row.startsAt,
    position: row.position,
    location: row.location,
    sentAt: row.sentAt,
    requesterUserId: row.requesterUserId,
    reminderWanted: row.reminderWanted ?? false,
    remindedAt: row.remindedAt,
    calendarEventId: row.calendarEventId,
  };
}

export function sentInterviewKey(to: string, startsAt: Date): string {
  return `${normalizeEmail(to)}|${startsAt.getTime()}`;
}
