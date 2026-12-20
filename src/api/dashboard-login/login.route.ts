import { registerApiRoute } from '@mastra/core/server';

import { loginDeps } from './login-deps';
import { requestReply, verifyReply, type LoginReply } from './login-handlers';

export const LOGIN_REQUEST_PATH = '/dashboard/login/request';

export const LOGIN_VERIFY_PATH = '/dashboard/login/verify';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

const send = ({ status, body }: LoginReply) => Response.json(body, { status, headers: HEADERS });

const meta = (summary: string) => ({
  summary,
  tags: ['dashboard'],
  responses: { 200: { description: 'Réponse' } },
});

export const loginRequestRoute = registerApiRoute(LOGIN_REQUEST_PATH, {
  method: 'POST',
  requiresAuth: false,
  openapi: meta('Demander un code de connexion par email'),
  handler: async (c) =>
    send(await requestReply(loginDeps(), c.req.header('x-forwarded-for'), () => c.req.json())),
});

export const loginVerifyRoute = registerApiRoute(LOGIN_VERIFY_PATH, {
  method: 'POST',
  requiresAuth: false,
  openapi: meta('Échanger un code contre une session'),
  handler: async (c) =>
    send(await verifyReply(loginDeps(), c.req.header('x-forwarded-for'), () => c.req.json())),
});
