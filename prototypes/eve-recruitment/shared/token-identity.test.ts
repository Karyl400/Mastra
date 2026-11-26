import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { tokenIdentity, TOKEN_AUDIENCE, TOKEN_ISSUER } from './token-identity';

const SECRET = 'a'.repeat(40);

function b64(value: object | Buffer): string {
  const raw = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
  return raw.toString('base64url');
}

function sign(sub: string, secret: string = SECRET, expOffset = 600): string {
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = b64({
    iss: TOKEN_ISSUER,
    aud: TOKEN_AUDIENCE,
    sub,
    iat: now,
    exp: now + expOffset,
  });
  const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  return `${header}.${payload}.${b64(signature)}`;
}

function request(token?: string): Request {
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  return new Request('https://example.test/eve/v1/session', { method: 'POST', headers });
}

describe('tokenIdentity', () => {
  const auth = tokenIdentity({ PROTOTYPE_JWT_SECRET: SECRET });

  it('accepte un jeton signé pour le manager', async () => {
    const result = await auth(request(sign('proto-manager')));
    expect(result?.principalId).toBe('proto-manager');
  });

  it('accepte un jeton signé pour un employé', async () => {
    const result = await auth(request(sign('proto-employee')));
    expect(result?.principalId).toBe('proto-employee');
  });

  it('ignore une requête sans jeton', async () => {
    expect(await auth(request())).toBeNull();
  });

  it('refuse un jeton signé avec un autre secret', async () => {
    expect(await auth(request(sign('proto-manager', 'b'.repeat(40))))).toBeNull();
  });

  it("refuse un nom qui n'est pas dans la liste", async () => {
    expect(await auth(request(sign('someone-else')))).toBeNull();
  });

  it('refuse un jeton expiré', async () => {
    expect(await auth(request(sign('proto-manager', SECRET, -600)))).toBeNull();
  });

  it("ne s'active pas sans secret, même avec un jeton", async () => {
    const withoutSecret = tokenIdentity({});
    expect(await withoutSecret(request(sign('proto-manager')))).toBeNull();
  });

  it('refuse un secret de moins de 32 caractères', async () => {
    const weak = tokenIdentity({ PROTOTYPE_JWT_SECRET: 'court' });
    expect(await weak(request(sign('proto-manager', 'court')))).toBeNull();
  });
});

describe('durée de vie du jeton', () => {
  const auth = tokenIdentity({ PROTOTYPE_JWT_SECRET: SECRET });

  it('refuse un jeton sans expiration', async () => {
    const header = b64({ alg: 'HS256', typ: 'JWT' });
    const payload = b64({ iss: TOKEN_ISSUER, aud: TOKEN_AUDIENCE, sub: 'proto-manager' });
    const signature = createHmac('sha256', SECRET).update(`${header}.${payload}`).digest();
    expect(await auth(request(`${header}.${payload}.${b64(signature)}`))).toBeNull();
  });

  it('refuse un jeton valable plus d’une heure', async () => {
    expect(await auth(request(sign('proto-manager', SECRET, 7200)))).toBeNull();
  });
});
