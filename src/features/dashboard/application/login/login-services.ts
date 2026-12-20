import type { DashboardPage } from '../../../../shared/dashboard-login/pages';
import { signSession, SESSION_TTL_MS } from '../../../../shared/dashboard-login/session';
import { hashLoginCode, newLoginCode } from '../../../../shared/dashboard-login/login-code';
import { pagesFor, type LoginMember, type LoginRules } from '../../domain/login/login-access';
import {
  LOGIN_CODE_TTL_MS,
  type LoginCodeRepository,
} from '../../domain/login/login-code.repository';

export interface LoginDeps {
  readonly findMember: (email: string) => Promise<LoginMember | null>;
  readonly codes: LoginCodeRepository;
  readonly sendCode: (to: string, code: string) => Promise<void>;
  readonly rules: LoginRules;
  readonly secret: string;
  readonly now: () => Date;
}

export async function requestLoginCode(deps: LoginDeps, email: string): Promise<boolean> {
  const pages = pagesFor(email, await deps.findMember(email), deps.rules);
  if (!pages) {
    return false;
  }
  const code = newLoginCode();
  const expiresAt = new Date(deps.now().getTime() + LOGIN_CODE_TTL_MS);
  await deps.codes.issue(email, hashLoginCode(email, code), expiresAt);
  await deps.sendCode(email, code);
  return true;
}

export interface LoginGrant {
  readonly token: string;
  readonly pages: readonly DashboardPage[];
  readonly expiresAt: number;
}

export async function verifyLoginCode(
  deps: LoginDeps,
  email: string,
  code: string,
): Promise<LoginGrant | null> {
  const now = deps.now();
  const verdict = await deps.codes.consume(email, hashLoginCode(email, code), now);
  const pages = verdict === 'ok' ? pagesFor(email, await deps.findMember(email), deps.rules) : null;
  if (!pages) {
    return null;
  }
  const expiresAt = now.getTime() + SESSION_TTL_MS;
  return { token: signSession({ email, pages, expiresAt }, deps.secret), pages, expiresAt };
}
