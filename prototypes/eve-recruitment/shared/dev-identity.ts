import type { AuthFn } from 'eve/channels/auth';

export const DEV_USER_HEADER = 'x-proto-user';
const DEV_USERS: ReadonlySet<string> = new Set(['proto-manager', 'proto-employee']);

export function devIdentity(env: NodeJS.ProcessEnv = process.env): AuthFn<Request> {
  return (request) => {
    if (env.EVE_DEV !== '1' || env.VERCEL === '1' || env.VERCEL_ENV) return null;
    const user = request.headers.get(DEV_USER_HEADER);
    if (!user || !DEV_USERS.has(user)) return null;
    return { attributes: {}, authenticator: 'proto-dev', principalId: user, principalType: 'user' };
  };
}
