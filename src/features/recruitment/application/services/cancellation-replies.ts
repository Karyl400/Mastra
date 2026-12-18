import { buildCancellationEmail } from '../../domain/services/cancellation-email';
import type { InterviewSchedule } from '../../domain/value-objects/interview-schedule';
import type { PendingInterviewEmail } from '../../domain/ports/pending-email.repository';

export const CANCELLATION_KEPT_REPLY =
  'D’accord, je n’annule pas. L’entretien reste prévu et rien n’est parti.';

export const CANCELLATION_EXPIRED_REPLY =
  'Cet entretien est déjà passé ou sa date n’est plus valide, donc je n’envoie rien.';

export function cancellationSentReply(pending: PendingInterviewEmail, whenLabel: string): string {
  const nom = pending.candidateName?.trim();
  const qui = nom ? `${nom} (${pending.to})` : pending.to;
  return `L’annulation est envoyée à *${qui}*, pour l’entretien du *${whenLabel}*.`;
}

export function renderCancellation(pending: PendingInterviewEmail, schedule: InterviewSchedule) {
  const { candidateName, replyTo } = pending;
  return buildCancellationEmail({
    candidateName: candidateName ?? undefined,
    schedule,
    replyTo: replyTo ?? undefined,
  });
}

export function cancellationConfirmText(input: {
  readonly to: string;
  readonly candidateName?: string | null;
  readonly whenLabel: string;
  readonly subject: string;
  readonly body: string;
}): string {
  const nom = input.candidateName?.trim();
  const destinataire = nom ? `${nom} (${input.to})` : input.to;

  return [
    `Voici l’email d’annulation que je peux envoyer à *${destinataire}*, pour l’entretien du *${input.whenLabel}*.`,
    '',
    `*Objet* — ${input.subject}`,
    '',
    input.body,
    '',
    `Veux-tu que je l’envoie à ${input.to} ? *Cet envoi est définitif.* Réponds « oui » ou « non ».`,
  ].join('\n');
}
