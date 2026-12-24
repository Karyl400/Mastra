import type { InterviewSchedule } from '../value-objects/interview-schedule';
import { CANDIDATE_EMAIL_COMPANY, type InterviewEmail } from './interview-email';

export interface CancellationEmailInput {
  readonly candidateName?: string;
  readonly schedule: InterviewSchedule;
  readonly replyTo?: string;
}

function cancellationLines(input: CancellationEmailInput): string[] {
  const name = input.candidateName?.trim();
  const contact = input.replyTo?.trim();
  return [
    name ? `Bonjour ${name},` : 'Bonjour,',
    '',
    `Nous devons malheureusement vous informer que l'entretien prévu le ${input.schedule.humanReadable} est annulé.`,
    ...(contact ? ['', `Pour toute question, vous pouvez écrire à ${contact}.`] : []),
    '',
    'Nous vous prions de nous excuser pour ce changement.',
    `L'équipe ${CANDIDATE_EMAIL_COMPANY}`,
  ];
}

export function buildCancellationEmail(input: CancellationEmailInput): InterviewEmail {
  return {
    subject: `Annulation de l'entretien ${CANDIDATE_EMAIL_COMPANY} - ${input.schedule.shortLabel}`,
    body: cancellationLines(input).join('\n'),
  };
}
