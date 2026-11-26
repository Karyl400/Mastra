import { requesterFor, type Person } from './people';
import { expertsOn, lookupByEmail, lookupPerson } from './people-lookup';
import { mayAct } from './write/rules';

export const NO_REQUESTER =
  "Je ne sais pas qui demande, donc je ne lis rien. Dis-le simplement, n'invente aucune réponse.";
const NO_ACCESS = "Je n'ai pas accès à ce dossier.";

export type Refusal = { readonly status: 'refused'; readonly hint: string };

export function refuse(hint: string): Refusal {
  return { status: 'refused', hint };
}

export function byName(principalId: string | undefined, name: string) {
  if (!requesterFor(principalId)) return refuse(NO_REQUESTER);
  const result = lookupPerson(name);
  if (!result.found) return { found: false, reason: result.reason, candidates: result.candidates };
  const { person } = result;
  return { found: true, name: `${person.firstName} ${person.lastName}`, title: person.title };
}

export function byTopic(principalId: string | undefined, topic: string) {
  if (!requesterFor(principalId)) return refuse(NO_REQUESTER);
  const experts = expertsOn(topic);
  return experts.length ? { found: true, experts } : { found: false, reason: 'no_match' };
}

export function readableTarget(requester: Person, email: string): Person | null {
  const target = lookupByEmail(email);
  return target && mayAct(requester, target) ? target : null;
}

export function employeeByEmail(principalId: string | undefined, email: string) {
  const requester = requesterFor(principalId);
  if (!requester) return refuse(NO_REQUESTER);
  const target = readableTarget(requester, email);
  return target
    ? { found: true, name: `${target.firstName} ${target.lastName}` }
    : refuse(NO_ACCESS);
}

export function profileByEmail(principalId: string | undefined, email: string) {
  const requester = requesterFor(principalId);
  if (!requester) return refuse(NO_REQUESTER);
  const p = readableTarget(requester, email);
  if (!p) return refuse(NO_ACCESS);
  return { found: true, name: `${p.firstName} ${p.lastName}`, title: p.title, skills: p.skills };
}
