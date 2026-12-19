import type { SentInterviewRepository } from '../../../domain/ports/sent-interview.repository';
import { bestEffort, type InterviewCalendarEditor } from './google-calendar-editor';

export async function eventIdOfTrace(
  sent: Partial<Pick<SentInterviewRepository, 'findUpcomingByEmail'>> | undefined,
  to: string,
  now: Date,
): Promise<string | undefined> {
  const found = await sent?.findUpcomingByEmail?.(to, now).catch(() => null);
  return found?.calendarEventId ?? undefined;
}

export async function dropEvent(
  editor: InterviewCalendarEditor | undefined,
  eventId: string | undefined,
): Promise<void> {
  if (editor && eventId) {
    await bestEffort('Événement d’agenda non supprimé', () => editor.remove(eventId));
  }
}

export async function moveEvent(
  editor: InterviewCalendarEditor | undefined,
  eventId: string | undefined,
  startsAt: Date,
): Promise<void> {
  if (editor && eventId) {
    await bestEffort('Événement d’agenda non déplacé', () => editor.move(eventId, startsAt));
  }
}
