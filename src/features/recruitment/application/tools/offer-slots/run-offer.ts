import { buildRunKey, type makeRunGuard } from '../../../../../shared/idempotency/guard';
import { planOffer } from '../../services/booking/plan-offer';
import { publishOffer, type OfferPublishDeps } from '../../services/booking/publish-offer';
import type { OfferSlotsInput } from '../offer-slots-input';
import { gateOfferRequest } from './offer-gate';
import { POSTED, REFUSED } from './offer-refusals';

interface Target {
  readonly channel: string;
  readonly userId: string;
}

async function planAndPublish(
  deps: OfferPublishDeps,
  now: Date,
  data: OfferSlotsInput,
  target: Target,
) {
  const links = data.links ?? 1;
  const plan = planOffer({ ...data, links, requesterUserId: target.userId, now });
  if (!plan.ok) {
    return REFUSED.bad_slots;
  }
  const posted = await publishOffer(deps, target.channel, plan.offer, plan.tokens);
  return posted ? null : REFUSED.post_failed;
}

async function publishOnce(
  deps: OfferPublishDeps,
  now: Date,
  runGuard: ReturnType<typeof makeRunGuard>,
  data: OfferSlotsInput,
  target: Target & { readonly eventTs: string | undefined },
) {
  const runKey = buildRunKey(target.eventTs, 'offerInterviewSlots', []);
  if (runKey && (await runGuard.get(runKey))) {
    return REFUSED.already_prepared;
  }
  const refusal = await planAndPublish(deps, now, data, target);
  if (refusal) {
    return refusal;
  }
  if (runKey) {
    await runGuard.remember(runKey, true);
  }
  return POSTED;
}

export async function runOffer(
  deps: OfferPublishDeps,
  now: Date,
  runGuard: ReturnType<typeof makeRunGuard>,
  data: OfferSlotsInput,
  request: Parameters<typeof gateOfferRequest>[0],
) {
  const gate = gateOfferRequest(request, data.location);
  return 'refusal' in gate ? gate.refusal : publishOnce(deps, now, runGuard, data, gate);
}
