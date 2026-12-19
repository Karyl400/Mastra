import { defineInternalWrite } from '../../../../shared/agent-runtime';
import { makeRunGuard } from '../../../../shared/idempotency/guard';
import type { OfferPublishDeps } from '../services/booking/publish-offer';
import { runOffer } from './offer-slots/run-offer';
import { offerSlotsInput } from './offer-slots-input';

export interface OfferInterviewSlotsDeps extends OfferPublishDeps {
  readonly now?: () => Date;
}

export function makeOfferInterviewSlots(deps: OfferInterviewSlotsDeps) {
  const now = deps.now ?? (() => new Date());
  const runGuard = makeRunGuard();

  return defineInternalWrite({
    id: 'offerInterviewSlots',
    description:
      'Crée des liens de réservation de créneaux d’entretien et les affiche au demandeur. N’écrit à aucun candidat.',
    inputSchema: offerSlotsInput,
    execute: (data, ctx) => runOffer(deps, now(), runGuard, data, ctx.request),
  });
}
