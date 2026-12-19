import type { InterviewSchedule } from '../value-objects/interview-schedule';
import { COMPANY_NAME, type InterviewEmail } from './interview-email';

export interface RescheduleEmailInput {
  readonly candidateName?: string;
  readonly previous: InterviewSchedule;
  readonly next: InterviewSchedule;
  readonly location?: string;
  readonly replyTo?: string;
}

function rescheduleLines(input: RescheduleEmailInput): string[] {
  const name = input.candidateName?.trim();
  const place = input.location?.trim();
  const contact = input.replyTo?.trim();
  return [
    name ? `Bonjour ${name},` : 'Bonjour,',
    '',
    `L'entretien prévu le ${input.previous.humanReadable} est déplacé.`,
    '',
    `Nouvelle date : ${input.next.humanReadable}`,
    ...(place ? [`Lieu : ${place}`] : []),
    ...(contact ? ['', `Merci de nous confirmer votre présence en écrivant à ${contact}.`] : []),
    '',
    'Nous vous prions de nous excuser pour ce changement.',
    `L'équipe ${COMPANY_NAME}`,
  ];
}

export function buildRescheduleEmail(input: RescheduleEmailInput): InterviewEmail {
  return {
    subject: `Entretien ${COMPANY_NAME} déplacé — ${input.next.shortLabel}`,
    body: rescheduleLines(input).join('\n'),
  };
}
