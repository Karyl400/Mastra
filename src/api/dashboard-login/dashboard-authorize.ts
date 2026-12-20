import {
  SESSION_PREFIX,
  sessionVerdict,
  type SessionVerdict,
} from '../../shared/dashboard-login/session';
import type { DashboardPage } from '../../shared/dashboard-login/pages';
import { constantTimeEquals, MIN_API_TOKEN_LENGTH } from '../../shared/security/api-auth';

function sessionDecision(verdict: SessionVerdict) {
  if (verdict === 'ok') {
    return { ok: true } as const;
  }
  return verdict === 'forbidden'
    ? ({ ok: false, status: 403, reason: 'page_not_allowed' } as const)
    : ({ ok: false, status: 401, reason: 'bad_dashboard_session' } as const);
}

export function authorizeDashboard(
  header: string | undefined,
  secret: string | undefined,
  page: DashboardPage = 'global',
): { ok: true } | { ok: false; status: 401 | 403 | 503; reason: string } {
  const configured = secret?.trim();
  if (!configured || configured.length < MIN_API_TOKEN_LENGTH) {
    return { ok: false, status: 503, reason: 'dashboard_token_not_configured' };
  }
  const bearer = (header ?? '').replace(/^Bearer /, '');
  if (bearer.startsWith(SESSION_PREFIX)) {
    return sessionDecision(sessionVerdict(bearer, configured, page, Date.now()));
  }
  if (!constantTimeEquals(header ?? '', `Bearer ${configured}`)) {
    return { ok: false, status: 401, reason: 'bad_dashboard_authorization' };
  }
  return { ok: true };
}
