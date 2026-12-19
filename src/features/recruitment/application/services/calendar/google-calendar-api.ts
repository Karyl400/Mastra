import type { CalendarEventInput } from './google-calendar';

export type Env = Readonly<Record<string, string | undefined>>;

const DEFAULT_DURATION_MIN = 60;

export function durationMs(env: Env): number {
  const minutes = Number(env.GOOGLE_CALENDAR_DURATION_MIN);
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_DURATION_MIN) * 60_000;
}

export async function accessToken(env: Env, fetcher: typeof fetch): Promise<string> {
  const res = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CALENDAR_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_CALENDAR_CLIENT_SECRET ?? '',
      refresh_token: env.GOOGLE_CALENDAR_REFRESH_TOKEN ?? '',
      grant_type: 'refresh_token',
    }),
  });
  const json = (await res.json()) as { access_token?: string };
  if (!res.ok || !json.access_token) {
    throw new Error(`Google a refusé le jeton (${res.status})`);
  }
  return json.access_token;
}

export function eventBody(event: CalendarEventInput, env: Env): string {
  const end = new Date(event.startsAt.getTime() + durationMs(env));
  return JSON.stringify({
    summary: event.title,
    start: { dateTime: event.startsAt.toISOString() },
    end: { dateTime: end.toISOString() },
    attendees: event.attendees.map((email) => ({ email })),
    conferenceData: {
      createRequest: {
        requestId: `kisso-${event.startsAt.getTime()}-${event.attendees.join(',')}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    },
  });
}

export function eventsUrl(env: Env): string {
  const id = encodeURIComponent(env.GOOGLE_CALENDAR_ID?.trim() || 'primary');
  return `https://www.googleapis.com/calendar/v3/calendars/${id}/events?conferenceDataVersion=1&sendUpdates=all`;
}
