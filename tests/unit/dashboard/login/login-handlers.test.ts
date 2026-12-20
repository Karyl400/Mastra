import { beforeEach, describe, expect, it, vi } from 'vitest';

const guard = vi.hoisted(() => ({ allowed: true }));

vi.mock('../../../../src/api/dashboard-login/login-guard', async (original) => ({
  ...(await original<typeof import('../../../../src/api/dashboard-login/login-guard')>()),
  withinHourlyLimit: async () => guard.allowed,
}));

import { requestReply, verifyReply } from '../../../../src/api/dashboard-login/login-handlers';
import type { LoginDeps } from '../../../../src/features/dashboard/application/login/login-services';
import { InMemoryLoginCodeRepository } from '../../../../src/features/dashboard/infrastructure/repositories/login/in-memory-login-code.repository';

const member = {
  isBot: false,
  isDeleted: false,
  isRestricted: false,
  isUltraRestricted: false,
  isManager: false,
  isRecruiter: true,
};

function deps(known: boolean, sent: string[] = []): LoginDeps {
  return {
    findMember: async () => (known ? member : null),
    codes: new InMemoryLoginCodeRepository(),
    sendCode: async (_to, code) => void sent.push(code),
    rules: { domains: ['kissohq.com'], admins: [] },
    secret: 's'.repeat(40),
    now: () => new Date(),
  };
}

const body = (value: unknown) => async () => value;

describe('routes de connexion', () => {
  beforeEach(() => {
    guard.allowed = true;
  });

  it('répond pareil pour une adresse autorisée et une adresse inconnue', async () => {
    const yes = await requestReply(deps(true), '1.1.1.1', body({ email: 'a@kissohq.com' }));
    const no = await requestReply(deps(false), '1.1.1.1', body({ email: 'zz@kissohq.com' }));
    expect(no).toEqual(yes);
    expect(yes.status).toBe(200);
  });

  it('répond pareil même quand l’envoi échoue', async () => {
    const broken = { ...deps(true), sendCode: async () => Promise.reject(new Error('smtp')) };
    const reply = await requestReply(broken, '1.1.1.1', body({ email: 'a@kissohq.com' }));
    expect(reply).toEqual({ status: 200, body: { ok: true } });
  });

  it('refuse une adresse mal formée et un corps illisible', async () => {
    expect(
      (await requestReply(deps(true), '1.1.1.1', body({ email: 'pas-un-email' }))).status,
    ).toBe(400);
    const unreadable = async () => Promise.reject(new Error('json'));
    expect((await requestReply(deps(true), '1.1.1.1', unreadable)).status).toBe(400);
  });

  it('refuse de servir sans jeton de tableau de bord configuré', async () => {
    const reply = await requestReply(
      { ...deps(true), secret: '' },
      '1.1.1.1',
      body({ email: 'a@kissohq.com' }),
    );
    expect(reply.status).toBe(503);
  });

  it('limite les demandes', async () => {
    guard.allowed = false;
    const reply = await requestReply(deps(true), '1.1.1.1', body({ email: 'a@kissohq.com' }));
    expect(reply.status).toBe(429);
  });

  it('échange le bon code contre une session, refuse le mauvais', async () => {
    const sent: string[] = [];
    const d = deps(true, sent);
    await requestReply(d, '1.1.1.1', body({ email: 'a@kissohq.com' }));
    const wrong = sent[0] === '000000' ? '111111' : '000000';
    expect(
      (await verifyReply(d, '1.1.1.1', body({ email: 'a@kissohq.com', code: wrong }))).status,
    ).toBe(401);
    const ok = await verifyReply(d, '1.1.1.1', body({ email: 'a@kissohq.com', code: sent[0] }));
    expect(ok.status).toBe(200);
    expect(String(ok.body.token)).toMatch(/^dsh\./);
  });

  it('refuse un code qui n’a pas 6 chiffres', async () => {
    const reply = await verifyReply(
      deps(true),
      '1.1.1.1',
      body({ email: 'a@kissohq.com', code: '12ab' }),
    );
    expect(reply.status).toBe(400);
  });
});
