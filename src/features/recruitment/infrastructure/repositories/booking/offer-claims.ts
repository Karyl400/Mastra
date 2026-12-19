import { and, eq, gt, isNull } from 'drizzle-orm';

import type { DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { interviewOffer, interviewOfferToken } from '../../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../../shared/rows-affected';
import type { OpenOffer } from '../../../domain/booking/interview-offer.repository';
import { readOpenSlots } from './slot-claims';

async function readLiveOffer(db: DatabaseInstance, tokenHash: string, now: Date) {
  const token = await db
    .select()
    .from(interviewOfferToken)
    .where(and(eq(interviewOfferToken.tokenHash, tokenHash), isNull(interviewOfferToken.usedAt)))
    .get();
  if (!token) {
    return undefined;
  }
  return db
    .select()
    .from(interviewOffer)
    .where(and(eq(interviewOffer.id, token.offerId), gt(interviewOffer.expiresAt, now)))
    .get();
}

export async function readOpenOffer(
  db: DatabaseInstance,
  tokenHash: string,
  now: Date,
): Promise<(OpenOffer & { offerId: string }) | null> {
  const offer = await readLiveOffer(db, tokenHash, now);
  if (!offer) {
    return null;
  }
  return {
    offerId: offer.id,
    requesterUserId: offer.requesterUserId,
    position: offer.position,
    location: offer.location,
    slots: await readOpenSlots(db, offer.id, now),
  };
}

export async function claimToken(
  db: DatabaseInstance,
  tokenHash: string,
  now: Date,
): Promise<boolean> {
  const result = await db
    .update(interviewOfferToken)
    .set({ usedAt: now })
    .where(and(eq(interviewOfferToken.tokenHash, tokenHash), isNull(interviewOfferToken.usedAt)));
  return affectedRowsOrThrow(result, 'la prise du lien de réservation') === 1;
}

export async function releaseToken(db: DatabaseInstance, tokenHash: string): Promise<void> {
  await db
    .update(interviewOfferToken)
    .set({ usedAt: null })
    .where(eq(interviewOfferToken.tokenHash, tokenHash));
}
