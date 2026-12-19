import { bookInterviewSlot } from '../../features/recruitment/application/services/booking/book-interview-slot';
import type { BookingRequest } from '../../features/recruitment/application/services/booking/book-interview-slot';
import { slotLabel } from '../../features/recruitment/domain/booking/booking-texts';
import type { OfferSlot } from '../../features/recruitment/domain/booking/interview-offer.repository';
import { hashBookingToken } from '../../shared/booking/booking-token';
import { logger } from '../../shared/logger';
import { bookingDeps } from './booking-deps';
import {
  BOOK_LIMIT_PER_MINUTE,
  READ_LIMIT_PER_MINUTE,
  bookingBody,
  clientKey,
  isWellFormedToken,
  withinLimit,
} from './booking-guard';

export interface BookingReply {
  readonly status: 200 | 400 | 404 | 409 | 429 | 503;
  readonly body: unknown;
}

const DEAD: BookingReply = { status: 404, body: { ok: false } };
const LIMITED: BookingReply = { status: 429, body: { ok: false } };

const slotsOf = (slots: readonly OfferSlot[]) =>
  slots.map((slot) => ({ id: slot.id, label: slotLabel(slot.startsAt) }));

export async function slotsReply(
  token: string | undefined,
  forwardedFor: string | undefined,
): Promise<BookingReply> {
  if (!(await withinLimit('read', clientKey(forwardedFor), READ_LIMIT_PER_MINUTE))) {
    return LIMITED;
  }
  if (!isWellFormedToken(token)) {
    return DEAD;
  }
  const offer = await bookingDeps().offers.findOpen(hashBookingToken(token), new Date());
  if (!offer) {
    return DEAD;
  }
  const { position, location } = offer;
  return { status: 200, body: { position, location, slots: slotsOf(offer.slots) } };
}

type BookingOutcome = Awaited<ReturnType<typeof bookInterviewSlot>>;

function outcomeReply(result: BookingOutcome | null): BookingReply {
  if (!result) {
    return { status: 503, body: { ok: false, reason: 'unavailable' } };
  }
  if (result.status === 'booked') {
    return { status: 200, body: { ok: true, label: slotLabel(result.startsAt) } };
  }
  if (result.status === 'slot_taken') {
    return { status: 409, body: { ok: false, slots: slotsOf(result.slots) } };
  }
  return DEAD;
}

async function runBooking(
  tokenHash: string,
  input: Omit<BookingRequest, 'tokenHash'>,
): Promise<BookingReply> {
  const result = await bookInterviewSlot(bookingDeps(), { tokenHash, ...input }).catch(
    (error: unknown) => {
      logger.error('Réservation interrompue', { error: String(error) });
      return null;
    },
  );
  return outcomeReply(result);
}

export async function submitReply(
  token: string | undefined,
  forwardedFor: string | undefined,
  readBody: () => Promise<unknown>,
): Promise<BookingReply> {
  if (!(await withinLimit('book', clientKey(forwardedFor), BOOK_LIMIT_PER_MINUTE))) {
    return LIMITED;
  }
  const body = bookingBody.safeParse(await readBody().catch(() => null));
  if (!isWellFormedToken(token)) {
    return DEAD;
  }
  if (!body.success) {
    return { status: 400, body: { ok: false, reason: 'bad_input' } };
  }
  return runBooking(hashBookingToken(token), body.data);
}
