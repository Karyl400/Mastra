import type { EmailBody } from '../../../../notification/domain/services/email-body';
import type {
  InterviewOfferRepository,
  OfferSlot,
} from '../../../domain/booking/interview-offer.repository';
import type { SentInterviewRepository } from '../../../domain/ports/sent-interview.repository';
import { afterBooking } from './after-booking';

export interface BookingDeps {
  readonly offers: InterviewOfferRepository;
  readonly sent: Pick<SentInterviewRepository, 'record'>;
  readonly notifyRequester: (userId: string, text: string) => Promise<unknown>;
  readonly sendEmail?: (to: string, subject: string, body: EmailBody) => Promise<unknown>;
  readonly now?: () => Date;
}

export interface BookingRequest {
  readonly tokenHash: string;
  readonly slotId: string;
  readonly name: string;
  readonly email: string;
}

export type BookingResult =
  | { readonly status: 'booked'; readonly startsAt: Date }
  | { readonly status: 'slot_taken'; readonly slots: readonly OfferSlot[] }
  | { readonly status: 'invalid_link' };

export async function bookInterviewSlot(
  deps: BookingDeps,
  request: BookingRequest,
): Promise<BookingResult> {
  const now = (deps.now ?? (() => new Date()))();
  const outcome = await deps.offers.book(request.tokenHash, request.slotId, now);
  if (outcome.status !== 'booked') {
    return outcome;
  }
  await afterBooking(deps, request, outcome, now);
  return { status: 'booked', startsAt: outcome.slot.startsAt };
}
