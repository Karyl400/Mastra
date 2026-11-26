import type { Person } from '../../../../shared/people';
import { requesterFor } from '../../../../shared/people';

export const NO_REQUESTER =
  "Je ne sais pas qui demande, donc je ne lis rien. Dis-le simplement, n'invente aucune réponse.";

export function requesterOf(principalId: string | undefined): Person | null {
  return requesterFor(principalId);
}

export type Refusal = { readonly status: 'refused'; readonly hint: string };

export function refuse(hint: string): Refusal {
  return { status: 'refused', hint };
}
