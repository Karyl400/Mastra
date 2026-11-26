import { jwtHmac, type AuthFn } from 'eve/channels/auth';

export const TOKEN_ISSUER = 'marcel-eve-prototype';
export const TOKEN_AUDIENCE = 'marcel-eve';
export const TOKEN_SUBJECTS: readonly string[] = ['proto-manager', 'proto-employee'];
const MIN_SECRET_LENGTH = 32;
const ISSUER_PREFIX = `${TOKEN_ISSUER}:`;

function withoutIssuerPrefix(principalId: string): string {
  return principalId.startsWith(ISSUER_PREFIX)
    ? principalId.slice(ISSUER_PREFIX.length)
    : principalId;
}

export function tokenIdentity(env: NodeJS.ProcessEnv = process.env): AuthFn<Request> {
  const secret = env.PROTOTYPE_JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return () => null;
  const verify = jwtHmac({
    algorithm: 'HS256',
    issuer: TOKEN_ISSUER,
    audiences: [TOKEN_AUDIENCE],
    secret,
    subjects: TOKEN_SUBJECTS,
  });
  return async (request) => {
    const auth = await verify(request);
    if (!auth) return null;
    return { ...auth, principalId: withoutIssuerPrefix(auth.principalId) };
  };
}
