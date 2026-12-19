import { durationMs, type Env } from './google-calendar-api';

export function eventUrl(env: Env, eventId: string): string {
  const id = encodeURIComponent(env.GOOGLE_CALENDAR_ID?.trim() || 'primary');
  return `https://www.googleapis.com/calendar/v3/calendars/${id}/events/${encodeURIComponent(eventId)}?sendUpdates=all`;
}

export function eventTimes(startsAt: Date, env: Env) {
  const end = new Date(startsAt.getTime() + durationMs(env));
  return { start: { dateTime: startsAt.toISOString() }, end: { dateTime: end.toISOString() } };
}
