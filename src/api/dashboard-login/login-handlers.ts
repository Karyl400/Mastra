import {
  requestLoginCode,
  verifyLoginCode,
  type LoginDeps,
} from '../../features/dashboard/application/login/login-services';
import { MIN_API_TOKEN_LENGTH } from '../../shared/security/api-auth';
import { logger } from '../../shared/logger';
import {
  REQUEST_PER_CLIENT,
  REQUEST_PER_EMAIL,
  VERIFY_PER_CLIENT,
  digest,
  requestBody,
  verifyBody,
  withinHourlyLimit,
} from './login-guard';

export interface LoginReply {
  readonly status: 200 | 400 | 401 | 429 | 503;
  readonly body: Record<string, unknown>;
}

const clientOf = (forwardedFor: string | undefined) =>
  forwardedFor?.split(',').pop()?.trim() || '?';

async function mayRequest(email: string, forwardedFor: string | undefined): Promise<boolean> {
  return (
    (await withinHourlyLimit('req-email', email, REQUEST_PER_EMAIL)) &&
    (await withinHourlyLimit('req-client', clientOf(forwardedFor), REQUEST_PER_CLIENT))
  );
}

async function deliver(deps: LoginDeps, email: string): Promise<void> {
  try {
    const sent = await requestLoginCode(deps, email);
    logger.info('Code de connexion demandé', { sent, who: digest(email) });
  } catch (error) {
    logger.error('Code de connexion non envoyé', { error: String(error), who: digest(email) });
  }
}

export async function requestReply(
  deps: LoginDeps,
  forwardedFor: string | undefined,
  readBody: () => Promise<unknown>,
): Promise<LoginReply> {
  if (deps.secret.length < MIN_API_TOKEN_LENGTH) {
    return { status: 503, body: { ok: false, reason: 'dashboard_token_not_configured' } };
  }
  const parsed = requestBody.safeParse(await readBody().catch(() => null));
  if (!parsed.success) {
    return { status: 400, body: { ok: false, reason: 'invalid_email' } };
  }
  if (!(await mayRequest(parsed.data.email, forwardedFor))) {
    return { status: 429, body: { ok: false, reason: 'too_many_requests' } };
  }
  await deliver(deps, parsed.data.email);
  return { status: 200, body: { ok: true } };
}

export async function verifyReply(
  deps: LoginDeps,
  forwardedFor: string | undefined,
  readBody: () => Promise<unknown>,
): Promise<LoginReply> {
  const parsed = verifyBody.safeParse(await readBody().catch(() => null));
  if (!parsed.success) {
    return { status: 400, body: { ok: false, reason: 'invalid_code' } };
  }
  if (!(await withinHourlyLimit('verify-client', clientOf(forwardedFor), VERIFY_PER_CLIENT))) {
    return { status: 429, body: { ok: false, reason: 'too_many_requests' } };
  }
  const grant = await verifyLoginCode(deps, parsed.data.email, parsed.data.code);
  if (!grant) {
    logger.warn('Code de connexion refusé', { who: digest(parsed.data.email) });
    return { status: 401, body: { ok: false, reason: 'bad_code' } };
  }
  return { status: 200, body: { ok: true, ...grant } };
}
