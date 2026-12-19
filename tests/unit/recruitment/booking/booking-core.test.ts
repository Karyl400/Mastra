import { describe, expect, it, vi } from 'vitest';

import { bookingLink } from '../../../../src/shared/booking/booking-link';
import {
  BOOKING_TOKEN_PATTERN,
  hashBookingToken,
  newBookingToken,
} from '../../../../src/shared/booking/booking-token';
import { planOffer } from '../../../../src/features/recruitment/application/services/booking/plan-offer';
import { bookInterviewSlot } from '../../../../src/features/recruitment/application/services/booking/book-interview-slot';
import {
  bookingBody,
  clientKey,
  isWellFormedToken,
} from '../../../../src/api/booking/booking-guard';

const NOW = new Date('2030-01-01T08:00:00Z');

describe('jeton de réservation', () => {
  it('fait 43 caractères, se hache et ne se répète pas', () => {
    const a = newBookingToken();
    expect(BOOKING_TOKEN_PATTERN.test(a.token)).toBe(true);
    expect(a.hash).toBe(hashBookingToken(a.token));
    expect(a.hash).not.toContain(a.token);
    expect(newBookingToken().token).not.toBe(a.token);
  });

  it('refuse un jeton mal formé', () => {
    expect(isWellFormedToken('court')).toBe(false);
    expect(isWellFormedToken(undefined)).toBe(false);
    expect(isWellFormedToken(newBookingToken().token)).toBe(true);
  });

  it('construit le lien sur le domaine public, surchargeable', () => {
    expect(bookingLink('abc', undefined)).toBe('https://marcel.zero.labs.kisso.app/reserver/abc');
    expect(bookingLink('abc', 'https://x.test/')).toBe('https://x.test/reserver/abc');
  });
});

describe('corps de réservation et clé client', () => {
  it('normalise et borne le corps', () => {
    const ok = bookingBody.safeParse({ slotId: 'o:1', name: ' Ada ', email: ' ADA@Ex.com ' });
    expect(ok.success && ok.data).toMatchObject({ name: 'Ada', email: 'ada@ex.com' });
    expect(bookingBody.safeParse({ slotId: 'o:1', name: 'Ada', email: 'x' }).success).toBe(false);
  });

  it('prend le dernier saut du proxy, haché', () => {
    expect(clientKey('1.1.1.1, 2.2.2.2')).toBe(clientKey('9.9.9.9, 2.2.2.2'));
    expect(clientKey('1.1.1.1')).toHaveLength(16);
  });
});

describe('planOffer', () => {
  const base = { links: 2, requesterUserId: 'U1', now: NOW };

  it('prévoit N liens valables 7 jours et trie les créneaux', () => {
    const plan = planOffer({ ...base, slots: ['2030-01-03T10:00', '2030-01-02T10:00'] });
    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.tokens).toHaveLength(2);
      expect(plan.offer.tokenHashes).toEqual(plan.tokens.map(hashBookingToken));
      expect(plan.offer.expiresAt.getTime() - NOW.getTime()).toBe(7 * 24 * 3_600_000);
      expect(plan.offer.slotTimes[0].getTime()).toBeLessThan(plan.offer.slotTimes[1].getTime());
    }
  });

  it('refuse un doublon, un passé et un texte illisible', () => {
    expect(planOffer({ ...base, slots: ['2030-01-02T10:00', '2030-01-02T10:00'] })).toMatchObject({
      ok: false,
      reason: 'duplicate_slot',
    });
    expect(planOffer({ ...base, slots: ['2020-01-02T10:00'] }).ok).toBe(false);
    expect(planOffer({ ...base, slots: ['bientôt'] }).ok).toBe(false);
  });
});

describe('bookInterviewSlot', () => {
  const slot = { id: 'o:1', startsAt: new Date('2030-01-02T10:00:00Z') };
  const booked = {
    status: 'booked' as const,
    offer: { requesterUserId: 'U1', position: 'Dev', location: 'Cotonou', slots: [slot] },
    slot,
  };
  const request = { tokenHash: 'h', slotId: 'o:1', name: 'Ada', email: 'ada@ex.com' };

  it('enregistre, prévient le demandeur et écrit au candidat', async () => {
    const deps = {
      offers: { book: vi.fn().mockResolvedValue(booked) } as never,
      sent: { record: vi.fn().mockResolvedValue(undefined) },
      notifyRequester: vi.fn().mockResolvedValue(undefined),
      sendEmail: vi.fn().mockResolvedValue(undefined),
      now: () => NOW,
    };
    const result = await bookInterviewSlot(deps, request);
    expect(result.status).toBe('booked');
    expect(deps.sent.record).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'ada@ex.com', reminderWanted: true, requesterUserId: 'U1' }),
    );
    expect(deps.notifyRequester).toHaveBeenCalledWith('U1', expect.any(String));
    expect(deps.sendEmail).toHaveBeenCalledOnce();
  });

  it('reste réussi même si les trois suites échouent', async () => {
    const boom = vi.fn().mockRejectedValue(new Error('panne'));
    const deps = {
      offers: { book: vi.fn().mockResolvedValue(booked) } as never,
      sent: { record: boom },
      notifyRequester: boom,
      sendEmail: boom,
      now: () => NOW,
    };
    expect((await bookInterviewSlot(deps, request)).status).toBe('booked');
    expect(boom).toHaveBeenCalledTimes(3);
  });

  it('ne fait rien après un créneau pris', async () => {
    const notifyRequester = vi.fn();
    const deps = {
      offers: { book: vi.fn().mockResolvedValue({ status: 'slot_taken', slots: [] }) } as never,
      sent: { record: vi.fn() },
      notifyRequester,
    };
    expect((await bookInterviewSlot(deps, request)).status).toBe('slot_taken');
    expect(notifyRequester).not.toHaveBeenCalled();
    expect(deps.sent.record).not.toHaveBeenCalled();
  });
});
