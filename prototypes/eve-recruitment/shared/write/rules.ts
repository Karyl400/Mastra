import type { ApprovalContext, ApprovalStatus } from 'eve/tools/approval';

import { isManagerPerson, requesterFor, type Person } from '../people';
import { lookupByEmail } from '../people-lookup';

export const DENIED = {
  noRequester:
    "Je ne sais pas qui demande, donc je ne fais rien. Dis-le simplement, n'invente rien.",
  forbidden:
    "Tu ne peux agir que sur ton propre dossier ; pour un collègue, c'est réservé à la direction. Dis-le sans proposer de contournement.",
  unknownPerson: "Je ne trouve personne avec cette adresse. Redemande-la, n'en invente aucune.",
  managerOnly:
    'Cette action est réservée à la direction. Dis-le simplement, sans proposer de contournement.',
} as const;

export function principalOf(ctx: ApprovalContext<unknown>): string | undefined {
  return ctx.session.auth.current?.principalId;
}

export function mayAct(requester: Person, target: Person): boolean {
  return isManagerPerson(requester) || requester.id === target.id;
}

export function denied(reason: string): ApprovalStatus {
  return { type: 'denied', reason };
}

export function actOnEmail(principalId: string | undefined, email: string | undefined) {
  const requester = requesterFor(principalId);
  if (!requester) return { ok: false as const, status: denied(DENIED.noRequester) };
  const target = email ? lookupByEmail(email) : requester;
  if (!target) {
    const reason = isManagerPerson(requester) ? DENIED.unknownPerson : DENIED.forbidden;
    return { ok: false as const, status: denied(reason) };
  }
  if (!mayAct(requester, target)) return { ok: false as const, status: denied(DENIED.forbidden) };
  return { ok: true as const, requester, target };
}

export function approvalFor(requester: Person, target: Person): ApprovalStatus {
  return requester.id === target.id ? 'approved' : 'user-approval';
}
