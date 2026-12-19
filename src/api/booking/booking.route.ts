import { registerApiRoute } from '@mastra/core/server';

import { BOOKING_PATH_PREFIX } from '../../shared/booking/booking-link';
import { slotsReply, submitReply, type BookingReply } from './booking-handlers';
import { BOOKING_PAGE, BOOKING_PAGE_POLICY } from './booking-page';

const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

const send = ({ status, body }: BookingReply) => Response.json(body, { status, headers: HEADERS });

const meta = (summary: string) => ({
  summary,
  tags: ['booking'],
  responses: { 200: { description: 'Réponse' } },
});

export const bookingPageRoute = registerApiRoute(`${BOOKING_PATH_PREFIX}/:token`, {
  method: 'GET',
  requiresAuth: false,
  openapi: meta('Page de réservation, la coquille sans aucune donnée'),
  handler: (c) =>
    c.newResponse(BOOKING_PAGE, 200, {
      ...HEADERS,
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': BOOKING_PAGE_POLICY,
    }),
});

export const bookingSlotsRoute = registerApiRoute(`${BOOKING_PATH_PREFIX}/:token/slots`, {
  method: 'GET',
  requiresAuth: false,
  openapi: meta('Créneaux encore libres derrière un lien'),
  handler: async (c) =>
    send(await slotsReply(c.req.param('token'), c.req.header('x-forwarded-for'))),
});

export const bookingSubmitRoute = registerApiRoute(`${BOOKING_PATH_PREFIX}/:token`, {
  method: 'POST',
  requiresAuth: false,
  openapi: meta('Réserver un créneau'),
  handler: async (c) =>
    send(
      await submitReply(c.req.param('token'), c.req.header('x-forwarded-for'), () => c.req.json()),
    ),
});
