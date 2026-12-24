import { FEEDBACK_RETENTION_MS } from '../ports/interview-feedback.repository';

const MONTH_MS = 30.44 * 24 * 60 * 60 * 1000;

export const FEEDBACK_RETENTION_PHRASE = `${Math.round(FEEDBACK_RETENTION_MS / MONTH_MS)} mois`;

export function feedbackAsk(candidateName: string | null, position: string | null): string {
  const who = candidateName ? `*${candidateName}*` : 'le candidat';
  const role = position ? ` (poste : ${position})` : '';
  return `Comment s’est passé l’entretien avec ${who}${role} ? Réponds par « avis : » suivi d’une ou deux phrases, ou par « pas d’avis ».`;
}

export function feedbackThanks(candidateName: string | null): string {
  const who = candidateName ? ` pour *${candidateName}*` : '';
  return `Noté${who}. Cet avis sera effacé ${FEEDBACK_RETENTION_PHRASE} après l’entretien.`;
}

export const FEEDBACK_DECLINED = 'D’accord, je ne note rien.';

export const FEEDBACK_NONE_FOUND = 'Je n’ai aucun avis te concernant sur cette personne.';
