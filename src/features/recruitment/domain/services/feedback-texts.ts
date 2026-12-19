export function feedbackAsk(candidateName: string | null, position: string | null): string {
  const who = candidateName ? `*${candidateName}*` : 'le candidat';
  const role = position ? ` (poste : ${position})` : '';
  return `Comment s’est passé l’entretien avec ${who}${role} ? Réponds par « avis : » suivi d’une ou deux phrases, ou par « pas d’avis ».`;
}

export function feedbackThanks(candidateName: string | null): string {
  const who = candidateName ? ` pour *${candidateName}*` : '';
  return `Noté${who}. Cet avis sera effacé six mois après l’entretien.`;
}

export const FEEDBACK_DECLINED = 'D’accord, je ne note rien.';

export const FEEDBACK_NONE_FOUND = 'Je n’ai aucun avis te concernant sur cette personne.';
