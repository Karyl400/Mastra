import { and, asc, eq, gt } from 'drizzle-orm';

import type { DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { interviewSlot } from '../../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../../shared/rows-affected';
import type { OfferSlot } from '../../../domain/booking/interview-offer.repository';

export async function readOpenSlots(
  db: DatabaseInstance,
  offerId: string,
  now: Date,
): Promise<OfferSlot[]> {
  const rows = await db
    .select()
    .from(interviewSlot)
    .where(
      and(
        eq(interviewSlot.offerId, offerId),
        eq(interviewSlot.status, 'open'),
        gt(interviewSlot.startsAt, now),
      ),
    )
    .orderBy(asc(interviewSlot.startsAt));
  return rows.map((row) => ({ id: row.id, startsAt: row.startsAt }));
}

export async function claimSlot(
  db: DatabaseInstance,
  offerId: string,
  slotId: string,
  now: Date,
): Promise<boolean> {
  const result = await db
    .update(interviewSlot)
    .set({ status: 'booked', bookedAt: now })
    .where(
      and(
        eq(interviewSlot.id, slotId),
        eq(interviewSlot.offerId, offerId),
        eq(interviewSlot.status, 'open'),
        gt(interviewSlot.startsAt, now),
      ),
    );
  return affectedRowsOrThrow(result, 'la prise du créneau') === 1;
}
