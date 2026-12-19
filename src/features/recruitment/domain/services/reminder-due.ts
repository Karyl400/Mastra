import type { SentInterview } from '../ports/sent-interview.repository';
import { localDayKey } from '../value-objects/local-day';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const REMINDER_MIN_LEAD_MS = 2 * HOUR_MS;
export const REMINDER_MIN_AGE_MS = 12 * HOUR_MS;
export const REMINDER_LOOKAHEAD_MS = 2 * DAY_MS;

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(toKey) - Date.parse(fromKey)) / DAY_MS);
}

export function isReminderDue(interview: SentInterview, now: Date): boolean {
  if (!interview.reminderWanted || interview.remindedAt) {
    return false;
  }
  const lead = interview.startsAt.getTime() - now.getTime();
  const age = now.getTime() - interview.sentAt.getTime();
  if (lead < REMINDER_MIN_LEAD_MS || age < REMINDER_MIN_AGE_MS) {
    return false;
  }
  const days = daysBetween(localDayKey(now), localDayKey(interview.startsAt));
  return days === 0 || days === 1;
}
