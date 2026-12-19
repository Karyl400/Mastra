import { describe, expect, it, vi } from 'vitest';
import { googleCalendarEditorFromEnv } from '../../../src/features/recruitment/application/services/calendar/google-calendar-editor';
import {
  createCalendarEvent,
  googleCalendarFromEnv,
} from '../../../src/features/recruitment/application/services/calendar/google-calendar';
import { confirmInterviewCancellation } from '../../../src/features/recruitment/application/services/confirm-interview-cancellation';
import { confirmInterviewReschedule } from '../../../src/features/recruitment/application/services/reschedule/confirm-interview-reschedule';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';

const ENV = {
  GOOGLE_CALENDAR_CLIENT_ID: 'id',
  GOOGLE_CALENDAR_CLIENT_SECRET: 'secret',
  GOOGLE_CALENDAR_REFRESH_TOKEN: 'refresh',
};
const NOW = new Date('2026-08-14T10:00:00.000Z');
const OLD = new Date('2026-08-20T13:00:00.000Z');
const NEW = new Date('2026-08-25T15:00:00.000Z');

function fakeFetch() {
  return vi.fn(async (url: string | URL | Request) =>
    String(url).includes('oauth2')
      ? new Response(JSON.stringify({ access_token: 'tok' }))
      : new Response(JSON.stringify({ id: 'evt-1', hangoutLink: 'https://meet.google.com/a' })),
  ) as unknown as typeof fetch;
}

function callsOf(fetcher: typeof fetch) {
  return (fetcher as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls;
}

describe('agenda Google — identifiant de l’événement', () => {
  it('rend l’identifiant avec le lien Meet', async () => {
    const out = await createCalendarEvent(googleCalendarFromEnv(ENV, fakeFetch()), {
      title: 'Entretien',
      startsAt: OLD,
      attendees: ['a@b.c'],
    });
    expect(out).toEqual({ meetLink: 'https://meet.google.com/a', eventId: 'evt-1' });
  });

  it('supprime puis déplace l’événement, et reste inactif sans identifiants', async () => {
    const fetcher = fakeFetch();
    const editor = googleCalendarEditorFromEnv(ENV, fetcher)!;
    await editor.remove('evt-1');
    await editor.move('evt-1', NEW);
    const [, del, , patch] = callsOf(fetcher);
    expect(del![1].method).toBe('DELETE');
    expect(del![0]).toContain('/events/evt-1');
    expect(patch![1].method).toBe('PATCH');
    expect(JSON.parse(String(patch![1].body)).start.dateTime).toBe(NEW.toISOString());
    expect(googleCalendarEditorFromEnv({}, fakeFetch())).toBeUndefined();
  });
});

async function world() {
  const sent = new InMemorySentInterviewRepository();
  await sent.record({
    to: 'jean@exemple.com',
    candidateName: 'Jean',
    startsAt: OLD,
    sentAt: NOW,
    calendarEventId: 'evt-1',
  });
  const pending = new InMemoryPendingInterviewEmailRepository();
  const calendarEditor = {
    remove: vi.fn(async () => undefined),
    move: vi.fn(async () => undefined),
  };
  const sendEmail = vi.fn(async (..._a: unknown[]) => undefined);
  return { sent, pending, calendarEditor, sendEmail };
}

function pendingOf(kind: 'cancel' | 'reschedule', startsAt: Date) {
  return {
    conversationId: 'D1',
    requesterUserId: 'U1',
    to: 'jean@exemple.com',
    candidateName: 'Jean',
    startsAt: startsAt.toISOString(),
    kind,
    createdAt: NOW,
  } as const;
}

describe('annuler ou déplacer garde l’agenda juste', () => {
  it('annuler supprime l’événement', async () => {
    const w = await world();
    const p = pendingOf('cancel', OLD);
    await w.pending.save(p);
    const out = await confirmInterviewCancellation({ ...w, now: () => NOW }, p, 'U1');
    expect(out.kind).toBe('sent');
    expect(w.calendarEditor.remove).toHaveBeenCalledWith('evt-1');
  });

  it('une erreur Google ne bloque pas l’annulation', async () => {
    const w = await world();
    w.calendarEditor.remove.mockRejectedValue(new Error('google'));
    const p = pendingOf('cancel', OLD);
    await w.pending.save(p);
    expect((await confirmInterviewCancellation({ ...w, now: () => NOW }, p, 'U1')).kind).toBe(
      'sent',
    );
  });

  it('déplacer met à jour l’événement et garde son identifiant', async () => {
    const w = await world();
    const p = pendingOf('reschedule', NEW);
    await w.pending.save(p);
    const out = await confirmInterviewReschedule({ ...w, now: () => NOW }, p, 'U1');
    expect(out).toMatchObject({ kind: 'sent', calendarEventId: 'evt-1' });
    expect(w.calendarEditor.move).toHaveBeenCalledWith('evt-1', NEW);
  });
});
