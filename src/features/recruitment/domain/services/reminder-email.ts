import type { InterviewSchedule } from '../value-objects/interview-schedule';
import { CANDIDATE_EMAIL_COMPANY, type InterviewEmail } from './interview-email';

export interface ReminderEmailInput {
  readonly candidateName?: string;
  readonly schedule: InterviewSchedule;
  readonly position?: string;
  readonly location?: string;
  readonly replyTo?: string;
}

function reminderLines(input: ReminderEmailInput): string[] {
  const name = input.candidateName?.trim();
  const position = input.position?.trim();
  const location = input.location?.trim();
  const contact = input.replyTo?.trim();
  return [
    name ? `Bonjour ${name},` : 'Bonjour,',
    '',
    position
      ? `Petit rappel : votre entretien pour le poste de ${position} a lieu le ${input.schedule.humanReadable}.`
      : `Petit rappel : votre entretien a lieu le ${input.schedule.humanReadable}.`,
    ...(location ? ['', `Lieu : ${location}`] : []),
    ...(contact ? ['', `En cas d'empêchement, merci d'écrire à ${contact}.`] : []),
    '',
    'À bientôt,',
    `L'équipe ${CANDIDATE_EMAIL_COMPANY}`,
  ];
}

export function buildReminderEmail(input: ReminderEmailInput): InterviewEmail {
  return {
    subject: `Rappel - entretien ${CANDIDATE_EMAIL_COMPANY} - ${input.schedule.shortLabel}`,
    body: reminderLines(input).join('\n'),
  };
}
