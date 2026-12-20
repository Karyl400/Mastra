import { describe, it, expect } from 'vitest';

import { authorizeDashboard } from '../../../src/api/dashboard.route';
import { signSession } from '../../../src/shared/dashboard-login/session';

const SECRET = 'jeton-de-test-de-trente-deux-caracteres';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * FAIL-CLOSED, comme `CRON_SECRET` et à l'inverse du reste du dépôt
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Le fail-open gouverne presque tout ici, et à raison : `readSlackContext` rend `undefined` hors
 * Slack, le marqueur de progression n'est jamais un point de panne, la mémoire dégrade en
 * silence. Dans chacun de ces cas, l'échec retire un confort.
 *
 * Ici il ouvrirait une route qui rend, en un GET, l'état d'avancement nominatif du personnel et
 * le compte des messages de chacun. Sans secret, cette page EST une fuite de données RH. Le refus
 * est donc un 503 — « je refuse de servir », et non un 401 qui suggérerait qu'un jeton existe.
 */
describe('authorizeDashboard', () => {
  it('REFUSE DE SERVIR quand aucun secret n’est configuré', () => {
    expect(authorizeDashboard('Bearer whatever', undefined)).toEqual({
      ok: false,
      status: 503,
      reason: 'dashboard_token_not_configured',
    });
  });

  it('refuse aussi un secret vide ou fait d’espaces — une variable posée à vide n’est pas posée', () => {
    expect(authorizeDashboard('Bearer ', '   ').ok).toBe(false);
    expect(authorizeDashboard('Bearer x', '').ok).toBe(false);
  });

  it('refuse un en-tête absent', () => {
    expect(authorizeDashboard(undefined, SECRET)).toEqual({
      ok: false,
      status: 401,
      reason: 'bad_dashboard_authorization',
    });
  });

  it('refuse un jeton faux, et refuse le secret nu sans le schéma', () => {
    expect(authorizeDashboard('Bearer wrong', SECRET).ok).toBe(false);
    expect(authorizeDashboard(SECRET, SECRET).ok).toBe(false);
  });

  it('accepte le bon jeton', () => {
    expect(authorizeDashboard(`Bearer ${SECRET}`, SECRET)).toEqual({ ok: true });
  });

  it('REFUSE DE SERVIR sur un secret trop court — il se devinerait', () => {
    expect(authorizeDashboard('Bearer court', 'court')).toEqual({
      ok: false,
      status: 503,
      reason: 'dashboard_token_not_configured',
    });
  });
});

describe('authorizeDashboard avec une session par email', () => {
  const KEY = 'k'.repeat(40);
  const make = (
    pages: Array<'global' | 'recruitment' | 'observability'>,
    expiresAt = Date.now() + 60_000,
  ) => `Bearer ${signSession({ email: 'a@kissohq.com', pages, expiresAt }, KEY)}`;

  it('un recruteur entre sur le recrutement et pas sur la page globale', () => {
    expect(authorizeDashboard(make(['recruitment']), KEY, 'recruitment').ok).toBe(true);
    expect(authorizeDashboard(make(['recruitment']), KEY, 'global')).toEqual({
      ok: false,
      status: 403,
      reason: 'page_not_allowed',
    });
  });

  it('une session expirée ou forgée est refusée en 401', () => {
    expect(authorizeDashboard(make(['global'], Date.now() - 1), KEY, 'global')).toMatchObject({
      status: 401,
    });
    expect(authorizeDashboard('Bearer dsh.x.y', KEY, 'global')).toMatchObject({ status: 401 });
  });

  it('le jeton unique garde l’accès à tout', () => {
    expect(authorizeDashboard(`Bearer ${KEY}`, KEY, 'recruitment').ok).toBe(true);
    expect(authorizeDashboard(`Bearer ${KEY}`, KEY, 'observability').ok).toBe(true);
  });
});
