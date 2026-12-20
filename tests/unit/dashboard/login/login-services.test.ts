import { describe, expect, it, vi } from 'vitest';

import {
  requestLoginCode,
  verifyLoginCode,
  type LoginDeps,
} from '../../../../src/features/dashboard/application/login/login-services';
import { LOGIN_CODE_TTL_MS } from '../../../../src/features/dashboard/domain/login/login-code.repository';
import { InMemoryLoginCodeRepository } from '../../../../src/features/dashboard/infrastructure/repositories/login/in-memory-login-code.repository';
import { verifySession } from '../../../../src/shared/dashboard-login/session';

const member = {
  isBot: false,
  isDeleted: false,
  isRestricted: false,
  isUltraRestricted: false,
  isManager: false,
  isRecruiter: true,
};

function setup(over: Partial<LoginDeps> = {}) {
  const clock = { at: new Date('2026-12-20T10:00:00Z') };
  const sent: Array<{ to: string; code: string }> = [];
  const deps: LoginDeps = {
    findMember: async () => member,
    codes: new InMemoryLoginCodeRepository(),
    sendCode: async (to, code) => void sent.push({ to, code }),
    rules: { domains: ['kissohq.com'], admins: [] },
    secret: 's'.repeat(40),
    now: () => clock.at,
    ...over,
  };
  return { deps, sent, clock };
}

describe('connexion par code', () => {
  it('envoie un code puis rend une session limitée au recrutement', async () => {
    const { deps, sent } = setup();
    expect(await requestLoginCode(deps, 'a@kissohq.com')).toBe(true);
    const grant = await verifyLoginCode(deps, 'a@kissohq.com', sent[0]!.code);
    expect(grant?.pages).toEqual(['recruitment']);
    expect(verifySession(grant!.token, deps.secret, deps.now().getTime())?.email).toBe(
      'a@kissohq.com',
    );
  });

  it('n’envoie rien à une adresse non autorisée', async () => {
    const { deps, sent } = setup();
    expect(await requestLoginCode(deps, 'x@gmail.com')).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('un code ne sert qu’une fois', async () => {
    const { deps, sent } = setup();
    await requestLoginCode(deps, 'a@kissohq.com');
    const code = sent[0]!.code;
    expect(await verifyLoginCode(deps, 'a@kissohq.com', code)).not.toBeNull();
    expect(await verifyLoginCode(deps, 'a@kissohq.com', code)).toBeNull();
  });

  it('un code expire', async () => {
    const { deps, sent, clock } = setup();
    await requestLoginCode(deps, 'a@kissohq.com');
    clock.at = new Date(clock.at.getTime() + LOGIN_CODE_TTL_MS + 1);
    expect(await verifyLoginCode(deps, 'a@kissohq.com', sent[0]!.code)).toBeNull();
  });

  it('cinq mauvais essais brûlent le code, même si le sixième est juste', async () => {
    const { deps, sent } = setup();
    await requestLoginCode(deps, 'a@kissohq.com');
    const wrong = sent[0]!.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      expect(await verifyLoginCode(deps, 'a@kissohq.com', wrong)).toBeNull();
    }
    expect(await verifyLoginCode(deps, 'a@kissohq.com', sent[0]!.code)).toBeNull();
  });

  it('un code demandé pour une adresse ne vaut pas pour une autre', async () => {
    const { deps, sent } = setup();
    await requestLoginCode(deps, 'a@kissohq.com');
    expect(await verifyLoginCode(deps, 'b@kissohq.com', sent[0]!.code)).toBeNull();
  });

  it('un rôle retiré entre la demande et la saisie ferme la porte', async () => {
    const { deps, sent } = setup();
    await requestLoginCode(deps, 'a@kissohq.com');
    const demoted = { ...deps, findMember: vi.fn(async () => ({ ...member, isRecruiter: false })) };
    expect(await verifyLoginCode(demoted, 'a@kissohq.com', sent[0]!.code)).toBeNull();
  });
});
