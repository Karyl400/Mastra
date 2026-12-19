import { logger } from '../../../../../shared/logger';
import { accessToken, eventBody, eventsUrl, type Env } from './google-calendar-api';

export interface CalendarEventInput {
  readonly title: string;
  readonly startsAt: Date;
  readonly attendees: readonly string[];
}

export type InterviewCalendar = (event: CalendarEventInput) => Promise<{ meetLink?: string }>;

async function postEvent(event: CalendarEventInput, env: Env, fetcher: typeof fetch) {
  const token = await accessToken(env, fetcher);
  const res = await fetcher(eventsUrl(env), {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: eventBody(event, env),
  });
  if (!res.ok) {
    throw new Error(`Google a refusé l’événement (${res.status})`);
  }
  const created = (await res.json()) as { hangoutLink?: string };
  return { meetLink: created.hangoutLink };
}

export function googleCalendarFromEnv(
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): InterviewCalendar | undefined {
  const keys = ['CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN'] as const;
  if (!keys.every((key) => env[`GOOGLE_CALENDAR_${key}`]?.trim())) {
    return undefined;
  }
  return (event) => postEvent(event, env, fetcher);
}

export async function createInterviewEvent(
  calendar: InterviewCalendar | undefined,
  event: CalendarEventInput,
): Promise<string | undefined> {
  if (!calendar) {
    return undefined;
  }
  try {
    return (await calendar(event)).meetLink;
  } catch (error) {
    logger.error('Événement d’agenda non créé — l’email part sans lien', { error: String(error) });
    return undefined;
  }
}
