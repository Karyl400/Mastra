import { describe, expect, it } from 'vitest';

import { signSession, verifySession } from '../../../../src/shared/dashboard-login/session';
import { hashLoginCode, newLoginCode } from '../../../../src/shared/dashboard-login/login-code';

const SECRET = 's'.repeat(40);
const session = { email: 'a@kissohq.com', pages: ['recruitment'] as const, expiresAt: 2_000 };

describe('session du tableau de bord', () => {
  it('se vérifie avec le bon secret avant son expiration', () => {
    const token = signSession(session, SECRET);
    expect(verifySession(token, SECRET, 1_000)?.email).toBe('a@kissohq.com');
  });

  it('expire', () => {
    expect(verifySession(signSession(session, SECRET), SECRET, 2_000)).toBeNull();
  });

  it('refuse un autre secret et une charge modifiée', () => {
    const token = signSession(session, SECRET);
    expect(verifySession(token, 'x'.repeat(40), 1_000)).toBeNull();
    const [prefixAndBody, sig] = token.split('.').slice(1);
    const forged = Buffer.from(JSON.stringify({ ...session, pages: ['global'] })).toString(
      'base64url',
    );
    expect(verifySession(`dsh.${forged}.${sig}`, SECRET, 1_000)).toBeNull();
    expect(prefixAndBody).toBeTruthy();
  });

  it('refuse le bruit', () => {
    for (const bad of ['', 'dsh.', 'dsh.a', 'dsh.a.b.c', 'Bearer x', 'dsh..']) {
      expect(verifySession(bad, SECRET, 1)).toBeNull();
    }
  });

  it('refuse une page inconnue même bien signée', () => {
    const token = signSession({ ...session, pages: ['admin' as never] }, SECRET);
    expect(verifySession(token, SECRET, 1_000)).toBeNull();
  });

  it('produit des codes à 6 chiffres et les lie à l’adresse', () => {
    expect(newLoginCode()).toMatch(/^\d{6}$/);
    expect(hashLoginCode('a@x.com', '123456')).not.toBe(hashLoginCode('b@x.com', '123456'));
  });
});
