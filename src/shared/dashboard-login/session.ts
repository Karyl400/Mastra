import { createHmac } from 'node:crypto';

import { constantTimeEquals } from '../security/api-auth';

import type { DashboardPage } from './pages';

export interface DashboardSession {
  readonly email: string;
  readonly pages: readonly DashboardPage[];
  readonly expiresAt: number;
}

export const SESSION_PREFIX = 'dsh.';

export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

const PAGES: readonly string[] = ['global', 'recruitment', 'observability'];

function mac(body: string, secret: string): string {
  return createHmac('sha256', `dashboard-session:${secret}`).update(body).digest('base64url');
}

export function signSession(session: DashboardSession, secret: string): string {
  const body = Buffer.from(JSON.stringify(session)).toString('base64url');
  return `${SESSION_PREFIX}${body}.${mac(body, secret)}`;
}

function parseSession(body: string): DashboardSession | null {
  try {
    const raw = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as DashboardSession;
    const valid = typeof raw.email === 'string' && Number.isFinite(raw.expiresAt);
    return valid && Array.isArray(raw.pages) && raw.pages.every((p) => PAGES.includes(p))
      ? raw
      : null;
  } catch {
    return null;
  }
}

export function verifySession(token: string, secret: string, now: number): DashboardSession | null {
  const [body, sig, extra] = token.slice(SESSION_PREFIX.length).split('.');
  if (!token.startsWith(SESSION_PREFIX) || !body || !sig || extra !== undefined) {
    return null;
  }
  if (!constantTimeEquals(sig, mac(body, secret))) {
    return null;
  }
  const session = parseSession(body);
  return session && session.expiresAt > now ? session : null;
}

export type SessionVerdict = 'ok' | 'invalid' | 'forbidden';

export function sessionVerdict(
  bearer: string,
  secret: string,
  page: DashboardPage,
  now: number,
): SessionVerdict {
  const session = verifySession(bearer, secret, now);
  if (!session) {
    return 'invalid';
  }
  return session.pages.includes(page) ? 'ok' : 'forbidden';
}
