import { getDb, type DatabaseInstance } from '../../../../../infrastructure/database/connection';
import {
  interviewOffer,
  interviewOfferToken,
  interviewSlot,
} from '../../../../../infrastructure/database/schema';
import type {
  BookOutcome,
  InterviewOfferRepository,
  NewInterviewOffer,
  OpenOffer,
} from '../../../domain/booking/interview-offer.repository';
import { claimToken, readOpenOffer, releaseToken } from './offer-claims';
import { claimSlot, readOpenSlots } from './slot-claims';

export class DrizzleInterviewOfferRepository implements InterviewOfferRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async create(offer: NewInterviewOffer): Promise<void> {
    const db = this.resolveDb();
    const { id, requesterUserId, position, location, createdAt, expiresAt } = offer;
    await db
      .insert(interviewOffer)
      .values({ id, requesterUserId, position, location, createdAt, expiresAt });
    await db.insert(interviewSlot).values(
      offer.slotTimes.map((startsAt, index) => ({
        id: `${id}:${index + 1}`,
        offerId: id,
        startsAt,
        status: 'open',
      })),
    );
    await db
      .insert(interviewOfferToken)
      .values(offer.tokenHashes.map((tokenHash) => ({ tokenHash, offerId: id })));
  }

  async findOpen(tokenHash: string, now: Date): Promise<OpenOffer | null> {
    return readOpenOffer(this.resolveDb(), tokenHash, now);
  }

  async book(tokenHash: string, slotId: string, now: Date): Promise<BookOutcome> {
    const db = this.resolveDb();
    const offer = await readOpenOffer(db, tokenHash, now);
    if (!offer || !(await claimToken(db, tokenHash, now))) {
      return { status: 'invalid_link' };
    }
    if (!(await claimSlot(db, offer.offerId, slotId, now))) {
      await releaseToken(db, tokenHash);
      return { status: 'slot_taken', slots: await readOpenSlots(db, offer.offerId, now) };
    }
    const slot = offer.slots.find((candidate) => candidate.id === slotId);
    return slot ? { status: 'booked', offer, slot } : { status: 'invalid_link' };
  }
}
