import { describe, it, expect, vi } from 'vitest';
import {
  createInterviewEvent,
  googleCalendarFromEnv,
} from '../../../src/features/recruitment/application/services/calendar/google-calendar';

const ENV = {
  GOOGLE_CALENDAR_CLIENT_ID: 'id',
  GOOGLE_CALENDAR_CLIENT_SECRET: 'secret',
  GOOGLE_CALENDAR_REFRESH_TOKEN: 'refresh',
};
const EVENT = {
  title: 'Entretien',
  startsAt: new Date('2027-01-12T09:00:00Z'),
  attendees: ['a@b.c'],
};

function fakeFetch(eventStatus = 200) {
  return vi.fn(async (url: string | URL | Request) =>
    String(url).includes('oauth2')
      ? new Response(JSON.stringify({ access_token: 'tok' }))
      : new Response(JSON.stringify({ hangoutLink: 'https://meet.google.com/abc-defg-hij' }), {
          status: eventStatus,
        }),
  ) as unknown as typeof fetch;
}

describe('agenda Google', () => {
  it('reste inactif sans identifiants', () => {
    expect(googleCalendarFromEnv({}, fakeFetch())).toBeUndefined();
  });

  it('crée l’événement et rend le lien Meet', async () => {
    const fetcher = fakeFetch();
    const link = await createInterviewEvent(googleCalendarFromEnv(ENV, fetcher), EVENT);
    expect(link).toBe('https://meet.google.com/abc-defg-hij');
    const call = (fetcher as unknown as { mock: { calls: [string, RequestInit][] } }).mock
      .calls[1]!;
    expect(call[0]).toContain('conferenceDataVersion=1');
    expect(JSON.parse(String(call[1].body)).attendees).toEqual([{ email: 'a@b.c' }]);
  });

  it('si Google refuse, l’envoi continue sans lien', async () => {
    const link = await createInterviewEvent(googleCalendarFromEnv(ENV, fakeFetch(403)), EVENT);
    expect(link).toBeUndefined();
  });
});
