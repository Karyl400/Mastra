import type { InterviewSchedule } from '../value-objects/interview-schedule';
import { COMPANY_NAME, type InterviewEmail } from './interview-email';

export interface CancellationEmailInput {
  readonly candidateName?: string;
  readonly schedule: InterviewSchedule;
  readonly replyTo?: string;
}

export function buildCancellationEmail(input: CancellationEmailInput): InterviewEmail {
  const subject = `Annulation de l'entretien ${COMPANY_NAME} — ${input.schedule.shortLabel}`;

  const name = input.candidateName?.trim();
  const lines: string[] = [name ? `Bonjour ${name},` : 'Bonjour,', ''];

  lines.push(
    `Nous devons malheureusement vous informer que l'entretien prévu le ${input.schedule.humanReadable} est annulé.`,
  );

  if (input.replyTo?.trim()) {
    lines.push('', `Pour toute question, vous pouvez écrire à ${input.replyTo.trim()}.`);
  }

  lines.push(
    '',
    'Nous vous prions de nous excuser pour ce changement.',
    `L'équipe ${COMPANY_NAME}`,
  );

  return { subject, body: lines.join('\n') };
}
