import { logger } from '../../../../../shared/logger';
import { textEmailBody } from '../../../../notification/domain/services/email-body';
import { bookedNoticeText } from '../../../domain/booking/booking-texts';
import type { BookOutcome } from '../../../domain/booking/interview-offer.repository';
import { buildInterviewEmail } from '../../../domain/services/interview-email';
import { parseInterviewSchedule } from '../../../domain/value-objects/interview-schedule';
import type { BookingDeps, BookingRequest } from './book-interview-slot';

type Booked = Extract<BookOutcome, { status: 'booked' }>;

async function attempt(what: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    logger.error(`Réservation : ${what} impossible`, { error: String(error) });
  }
}

function recordInterview(deps: BookingDeps, request: BookingRequest, booked: Booked, now: Date) {
  const { offer, slot } = booked;
  return attempt('enregistrement de l’entretien', () =>
    deps.sent.record({
      to: request.email,
      candidateName: request.name,
      startsAt: slot.startsAt,
      position: offer.position,
      location: offer.location,
      sentAt: now,
      requesterUserId: offer.requesterUserId,
      reminderWanted: true,
    }),
  );
}

async function confirmByEmail(
  deps: BookingDeps,
  request: BookingRequest,
  booked: Booked,
  now: Date,
): Promise<void> {
  const { offer, slot } = booked;
  const parsed = parseInterviewSchedule(slot.startsAt.toISOString(), new Date(now.getTime() - 1));
  if (deps.sendEmail && parsed.ok) {
    const email = buildInterviewEmail({
      candidateName: request.name,
      schedule: parsed.schedule,
      position: offer.position ?? undefined,
      location: offer.location ?? undefined,
    });
    await attempt('email de confirmation', () =>
      deps.sendEmail!(request.email, email.subject, textEmailBody(email.body)),
    );
  }
}

export async function afterBooking(
  deps: BookingDeps,
  request: BookingRequest,
  booked: Booked,
  now: Date,
): Promise<void> {
  const { offer, slot } = booked;
  await recordInterview(deps, request, booked, now);
  const notice = bookedNoticeText({ ...request, at: slot.startsAt, position: offer.position });
  await attempt('avis au recruteur', () => deps.notifyRequester(offer.requesterUserId, notice));
  await confirmByEmail(deps, request, booked, now);
}
