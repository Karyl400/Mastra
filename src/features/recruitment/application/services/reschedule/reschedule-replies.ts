import { buildRescheduleEmail } from '../../../domain/services/reschedule-email';
import type { InterviewSchedule } from '../../../domain/value-objects/interview-schedule';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';

export const RESCHEDULE_KEPT_REPLY =
  'D’accord, je ne déplace pas. L’entretien reste à sa date et rien n’est parti.';

export const RESCHEDULE_LOST_REPLY =
  'Je ne retrouve plus l’entretien d’origine de ce candidat, donc rien n’est parti.';

export const RESCHEDULE_EXPIRED_REPLY =
  'La nouvelle date n’est plus valide, donc rien n’est parti. Redemande le déplacement avec une autre date.';

function whom(pending: PendingInterviewEmail): string {
  const nom = pending.candidateName?.trim();
  return nom ? `${nom} (${pending.to})` : pending.to;
}

export function rescheduleSentReply(pending: PendingInterviewEmail, next: string): string {
  return `Le déplacement est envoyé à *${whom(pending)}* : le nouvel entretien est le *${next}*.`;
}

export function renderReschedule(
  pending: PendingInterviewEmail,
  previous: InterviewSchedule,
  next: InterviewSchedule,
) {
  return buildRescheduleEmail({
    candidateName: pending.candidateName ?? undefined,
    previous,
    next,
    location: pending.location ?? undefined,
    replyTo: pending.replyTo ?? undefined,
  });
}

export function rescheduleConfirmText(input: {
  readonly pending: PendingInterviewEmail;
  readonly subject: string;
  readonly body: string;
  readonly previousLabel: string;
  readonly nextLabel: string;
}): string {
  const { pending, subject, body, previousLabel, nextLabel } = input;
  return [
    `Voici l’email de déplacement que je peux envoyer à *${whom(pending)}* : du *${previousLabel}* au *${nextLabel}*.`,
    '',
    `*Objet* — ${subject}`,
    '',
    body,
    '',
    `Veux-tu que je l’envoie à ${pending.to} ? *Cet envoi est définitif.* Réponds « oui » ou « non ».`,
  ].join('\n');
}
