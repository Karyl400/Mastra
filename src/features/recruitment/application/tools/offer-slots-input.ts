import { z } from 'zod';

import { MAX_OFFER_LINKS, MAX_OFFER_SLOTS } from '../../domain/booking/interview-offer.repository';

export const offerSlotsInput = z.object({
  slots: z
    .array(z.string())
    .min(1)
    .max(MAX_OFFER_SLOTS)
    .describe(
      'Créneaux proposés, date et heure LOCALES, ex. 2026-09-15T10:00. Un élément par créneau. Transcris ce qui a été dit, n’invente ni jour ni heure.',
    ),
  links: z
    .number()
    .int()
    .min(1)
    .max(MAX_OFFER_LINKS)
    .optional()
    .describe('Nombre de candidats à inviter (un lien chacun). Omets-le pour un seul.'),
  position: z.string().max(80).optional().describe('Poste concerné, si précisé.'),
  location: z.string().max(200).optional().describe('Lieu physique ou lien de visio, si précisé.'),
});

export type OfferSlotsInput = z.infer<typeof offerSlotsInput>;
