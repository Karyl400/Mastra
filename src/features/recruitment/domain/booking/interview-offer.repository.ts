export const BOOKING_LINK_VALIDITY_MS = 7 * 24 * 60 * 60 * 1000;

export const MAX_OFFER_SLOTS = 8;

export const MAX_OFFER_LINKS = 10;

export interface OfferSlot {
  readonly id: string;
  readonly startsAt: Date;
}

export interface NewInterviewOffer {
  readonly id: string;
  readonly requesterUserId: string;
  readonly position?: string;
  readonly location?: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly slotTimes: readonly Date[];
  readonly tokenHashes: readonly string[];
}

export interface OpenOffer {
  readonly requesterUserId: string;
  readonly position: string | null;
  readonly location: string | null;
  readonly slots: readonly OfferSlot[];
}

export type BookOutcome =
  | { readonly status: 'booked'; readonly offer: OpenOffer; readonly slot: OfferSlot }
  | { readonly status: 'slot_taken'; readonly slots: readonly OfferSlot[] }
  | { readonly status: 'invalid_link' };

export interface InterviewOfferRepository {
  create(offer: NewInterviewOffer): Promise<void>;

  findOpen(tokenHash: string, now: Date): Promise<OpenOffer | null>;

  book(tokenHash: string, slotId: string, now: Date): Promise<BookOutcome>;
}
