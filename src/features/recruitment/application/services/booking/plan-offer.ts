import { newBookingToken } from '../../../../../shared/booking/booking-token';
import {
  BOOKING_LINK_VALIDITY_MS,
  type NewInterviewOffer,
} from '../../../domain/booking/interview-offer.repository';
import { parseInterviewSchedule } from '../../../domain/value-objects/interview-schedule';

export type OfferPlanError = 'invalid_date' | 'date_in_past' | 'date_too_far' | 'duplicate_slot';

function parseTimes(
  slots: readonly string[],
  now: Date,
): Date[] | { ok: false; reason: OfferPlanError } {
  const times: Date[] = [];
  for (const text of slots) {
    const parsed = parseInterviewSchedule(text, now);
    if (!parsed.ok) {
      return parsed;
    }
    times.push(parsed.schedule.at);
  }
  const distinct = new Set(times.map((at) => at.getTime())).size === times.length;
  return distinct ? times : { ok: false, reason: 'duplicate_slot' };
}

interface PlanInput {
  slots: readonly string[];
  links: number;
  requesterUserId: string;
  position?: string;
  location?: string;
  now: Date;
}

function buildOffer(input: PlanInput, times: Date[], hashes: string[]): NewInterviewOffer {
  return {
    id: newBookingToken().token.slice(0, 22),
    requesterUserId: input.requesterUserId,
    position: input.position,
    location: input.location,
    createdAt: input.now,
    expiresAt: new Date(input.now.getTime() + BOOKING_LINK_VALIDITY_MS),
    slotTimes: [...times].sort((a, b) => a.getTime() - b.getTime()),
    tokenHashes: hashes,
  };
}

export function planOffer(
  input: PlanInput,
):
  { ok: true; offer: NewInterviewOffer; tokens: string[] } | { ok: false; reason: OfferPlanError } {
  const times = parseTimes(input.slots, input.now);
  if (!Array.isArray(times)) {
    return times;
  }
  const issued = Array.from({ length: input.links }, () => newBookingToken());
  const offer = buildOffer(
    input,
    times,
    issued.map((entry) => entry.hash),
  );
  return { ok: true, offer, tokens: issued.map((entry) => entry.token) };
}
