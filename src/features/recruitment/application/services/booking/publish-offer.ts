import { bookingLink } from '../../../../../shared/booking/booking-link';
import { logger } from '../../../../../shared/logger';
import { offerPostedText } from '../../../domain/booking/booking-texts';
import type {
  InterviewOfferRepository,
  NewInterviewOffer,
} from '../../../domain/booking/interview-offer.repository';

export interface OfferPublishDeps {
  readonly chat: { sendText(channelId: string, text: string): Promise<unknown> };
  readonly offers: InterviewOfferRepository;
}

export async function publishOffer(
  deps: OfferPublishDeps,
  channel: string,
  offer: NewInterviewOffer,
  tokens: readonly string[],
): Promise<boolean> {
  try {
    await deps.offers.create(offer);
    const links = tokens.map((token) => bookingLink(token));
    await deps.chat.sendText(
      channel,
      offerPostedText({ slots: offer.slotTimes, links, expiresAt: offer.expiresAt }),
    );
    return true;
  } catch (error) {
    logger.error('Offre de créneaux non créée', { error: String(error) });
    return false;
  }
}
