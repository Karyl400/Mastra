import { jwtHmac, type AuthFn } from 'eve/channels/auth';

export const TOKEN_ISSUER = 'marcel-eve-prototype';
export const TOKEN_AUDIENCE = 'marcel-eve';
export const TOKEN_SUBJECTS: readonly string[] = ['proto-manager', 'proto-employee'];
const MIN_SECRET_LENGTH = 32;
const ISSUER_PREFIX = `${TOKEN_ISSUER}:`;
export const MAX_TOKEN_LIFETIME_SECONDS = 3600;

function expiryOf(request: Request): number | null {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  try {
    const payload = JSON.parse(
      Buffer.from(token?.split('.')[1] ?? '', 'base64url').toString('utf8'),
    );
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

function hasBoundedLifetime(request: Request, nowSeconds: number): boolean {
  const exp = expiryOf(request);
  return exp !== null && exp - nowSeconds <= MAX_TOKEN_LIFETIME_SECONDS;
}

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
    if (!auth || !hasBoundedLifetime(request, Date.now() / 1000)) return null;
    return { ...auth, principalId: withoutIssuerPrefix(auth.principalId) };
  };
}
