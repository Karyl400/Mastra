import { readFileSync } from 'node:fs';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import * as schema from '../../../../src/infrastructure/database/schema';
import { DrizzleInterviewOfferRepository } from '../../../../src/features/recruitment/infrastructure/repositories/booking/drizzle-interview-offer.repository';
import type { NewInterviewOffer } from '../../../../src/features/recruitment/domain/booking/interview-offer.repository';

const NOW = new Date('2030-01-01T08:00:00Z');
const HOUR = 3_600_000;

function offer(overrides: Partial<NewInterviewOffer> = {}): NewInterviewOffer {
  return {
    id: 'offer1',
    requesterUserId: 'U1',
    position: 'Dev',
    location: 'Cotonou',
    createdAt: NOW,
    expiresAt: new Date(NOW.getTime() + 7 * 24 * HOUR),
    slotTimes: [new Date(NOW.getTime() + 24 * HOUR), new Date(NOW.getTime() + 48 * HOUR)],
    tokenHashes: ['tokA', 'tokB'],
    ...overrides,
  };
}

describe('réservation de créneaux contre une vraie base libsql', () => {
  let client: Client;
  let repo: DrizzleInterviewOfferRepository;

  beforeEach(async () => {
    client = createClient({ url: ':memory:' });
    await client.executeMultiple(readFileSync('scripts/ddl/interview-booking.sql', 'utf8'));
    repo = new DrizzleInterviewOfferRepository(() => drizzle(client, { schema }) as never);
    await repo.create(offer());
  });
  afterEach(() => client.close());

  it('rend les créneaux ouverts d’un lien valide', async () => {
    const found = await repo.findOpen('tokA', NOW);
    expect(found?.slots).toHaveLength(2);
    expect(found?.position).toBe('Dev');
  });

  it('ignore un lien inconnu et un lien expiré', async () => {
    expect(await repo.findOpen('nope', NOW)).toBeNull();
    expect(await repo.findOpen('tokA', new Date(NOW.getTime() + 8 * 24 * HOUR))).toBeNull();
  });

  it('un lien ne sert qu’une fois', async () => {
    const slots = (await repo.findOpen('tokA', NOW))!.slots;
    expect((await repo.book('tokA', slots[0].id, NOW)).status).toBe('booked');
    expect((await repo.book('tokA', slots[1].id, NOW)).status).toBe('invalid_link');
    expect(await repo.findOpen('tokA', NOW)).toBeNull();
  });

  it('un seul candidat par créneau, même en concurrence', async () => {
    const slotId = (await repo.findOpen('tokA', NOW))!.slots[0].id;
    const results = await Promise.all([
      repo.book('tokA', slotId, NOW),
      repo.book('tokB', slotId, NOW),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual(['booked', 'slot_taken']);
  });

  it('un créneau perdu rend le lien et propose les créneaux restants', async () => {
    const slots = (await repo.findOpen('tokA', NOW))!.slots;
    await repo.book('tokA', slots[0].id, NOW);
    const lost = await repo.book('tokB', slots[0].id, NOW);
    expect(lost.status).toBe('slot_taken');
    if (lost.status === 'slot_taken') expect(lost.slots.map((s) => s.id)).toEqual([slots[1].id]);
    expect((await repo.book('tokB', slots[1].id, NOW)).status).toBe('booked');
  });

  it('refuse un créneau passé', async () => {
    const slotId = (await repo.findOpen('tokA', NOW))!.slots[0].id;
    const later = new Date(NOW.getTime() + 30 * HOUR);
    expect((await repo.book('tokA', slotId, later)).status).toBe('slot_taken');
  });
});
