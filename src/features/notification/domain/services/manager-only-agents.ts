import { ESCALATION_CONTACT } from '../../../../shared/escalation';

export const MANAGER_ONLY_AGENTS: ReadonlySet<string> = new Set(['recruitmentAgent']);

export const MANAGER_ONLY_REPLY =
  `Inviter un candidat à un entretien est réservé à ${ESCALATION_CONTACT}. ` +
  'Je ne prépare donc rien de mon côté : transmets-lui le nom, le poste et le créneau, ' +
  'et il pourra me le demander directement.';

export function managerOnlyRefusal(
  agentId: string,
  accessLevel: string | undefined,
): string | null {
  if (!MANAGER_ONLY_AGENTS.has(agentId) || accessLevel === 'full' || accessLevel === 'recruiter') {
    return null;
  }
  return MANAGER_ONLY_REPLY;
}
