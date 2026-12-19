import { logger } from '../../../../../shared/logger';
import { accessToken, type Env } from './google-calendar-api';
import { eventTimes, eventUrl } from './google-calendar-urls';
import { calendarConfigured } from './google-calendar';

export interface InterviewCalendarEditor {
  readonly remove: (eventId: string) => Promise<void>;
  readonly move: (eventId: string, startsAt: Date) => Promise<void>;
}

async function call(env: Env, fetcher: typeof fetch, eventId: string, init: RequestInit) {
  const token = await accessToken(env, fetcher);
  const res = await fetcher(eventUrl(env, eventId), {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  if (!res.ok && res.status !== 410) {
    throw new Error(`Google a refusé la modification (${res.status})`);
  }
}

export function googleCalendarEditorFromEnv(
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): InterviewCalendarEditor | undefined {
  if (!calendarConfigured(env)) {
    return undefined;
  }
  return {
    remove: (eventId) => call(env, fetcher, eventId, { method: 'DELETE' }),
    move: (eventId, startsAt) =>
      call(env, fetcher, eventId, {
        method: 'PATCH',
        body: JSON.stringify(eventTimes(startsAt, env)),
      }),
  };
}

export async function bestEffort(label: string, action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (error) {
    logger.error(label, { error: String(error) });
  }
}
