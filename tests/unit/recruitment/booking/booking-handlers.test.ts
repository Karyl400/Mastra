import { beforeEach, describe, expect, it, vi } from 'vitest';

const guard = vi.hoisted(() => ({ allowed: true }));
const offers = vi.hoisted(() => ({ findOpen: vi.fn(), book: vi.fn() }));

vi.mock('../../../../src/api/booking/booking-guard', async (original) => ({
  ...(await original<typeof import('../../../../src/api/booking/booking-guard')>()),
  withinLimit: async () => guard.allowed,
}));
vi.mock('../../../../src/api/booking/booking-deps', () => ({
  bookingDeps: () => ({
    offers,
    sent: { record: vi.fn() },
    notifyRequester: vi.fn(),
  }),
}));

import { slotsReply, submitReply } from '../../../../src/api/booking/booking-handlers';
import { newBookingToken } from '../../../../src/shared/booking/booking-token';

const token = newBookingToken().token;
const body = { slotId: 'o:1', name: 'Ada', email: 'ada@ex.com' };

describe('réponses publiques de réservation', () => {
  beforeEach(() => {
    guard.allowed = true;
    offers.findOpen.mockReset();
    offers.book.mockReset();
  });

  it('rend le même 404 pour un jeton mal formé et un jeton inconnu', async () => {
    offers.findOpen.mockResolvedValue(null);
    const malformed = await slotsReply('x', '1.1.1.1');
    const unknown = await slotsReply(token, '1.1.1.1');
    expect(malformed).toEqual(unknown);
    expect(unknown.status).toBe(404);
  });

  it('rend les créneaux sans identifiant de personne', async () => {
    offers.findOpen.mockResolvedValue({
      requesterUserId: 'U1',
      position: 'Dev',
      location: null,
      slots: [{ id: 'o:1', startsAt: new Date('2030-01-02T10:00:00Z') }],
    });
    const reply = await slotsReply(token, '1.1.1.1');
    expect(reply.status).toBe(200);
    expect(JSON.stringify(reply.body)).not.toContain('U1');
  });

  it('refuse avec 429 au-delà de la limite, avant toute lecture', async () => {
    guard.allowed = false;
    expect((await slotsReply(token, '1.1.1.1')).status).toBe(429);
    expect((await submitReply(token, '1.1.1.1', async () => body)).status).toBe(429);
    expect(offers.findOpen).not.toHaveBeenCalled();
  });

  it('refuse un corps invalide (400) sans réserver', async () => {
    const reply = await submitReply(token, '1.1.1.1', async () => ({ ...body, email: 'x' }));
    expect(reply.status).toBe(400);
    expect(offers.book).not.toHaveBeenCalled();
  });

  it('répond 409 avec les créneaux restants quand le créneau est pris', async () => {
    offers.book.mockResolvedValue({
      status: 'slot_taken',
      slots: [{ id: 'o:2', startsAt: new Date('2030-01-03T10:00:00Z') }],
    });
    const reply = await submitReply(token, '1.1.1.1', async () => body);
    expect(reply.status).toBe(409);
  });

  it('répond 503 quand la réservation plante, 404 sur lien invalide', async () => {
    offers.book.mockRejectedValueOnce(new Error('panne'));
    expect((await submitReply(token, '1.1.1.1', async () => body)).status).toBe(503);
    offers.book.mockResolvedValueOnce({ status: 'invalid_link' });
    expect((await submitReply(token, '1.1.1.1', async () => body)).status).toBe(404);
  });
});
