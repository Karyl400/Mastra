import { FEEDBACK_RETENTION_PHRASE } from '../../../domain/services/feedback-texts';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';

export const ABSENCE_NOTED_REPLY = `Noté : candidat absent. Cet avis sera effacé ${FEEDBACK_RETENTION_PHRASE} après l’entretien.`;

export const ABSENCE_KEPT_REPLY = 'D’accord, je n’écris pas au candidat. Rien n’est parti.';

function whom(pending: PendingInterviewEmail): string {
  const nom = pending.candidateName?.trim();
  return nom ? `${nom} (${pending.to})` : pending.to;
}

export function absenceSentReply(pending: PendingInterviewEmail): string {
  return `Le message de reprise de contact est envoyé à *${whom(pending)}*.`;
}

export function absenceConfirmText(
  pending: PendingInterviewEmail,
  email: { readonly subject: string; readonly body: string },
): string {
  return [
    `Je peux écrire à *${whom(pending)}* pour lui proposer de reprendre contact :`,
    '',
    `*Objet* : ${email.subject}`,
    '',
    email.body,
    '',
    `Veux-tu que je l’envoie à ${pending.to} ? *Cet envoi est définitif.* Réponds « oui » ou « non ».`,
  ].join('\n');
}
