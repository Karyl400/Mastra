import { COMPANY_NAME, type InterviewEmail } from '../interview-email';

export interface AbsenceEmailInput {
  readonly candidateName?: string;
  readonly missedDayLabel: string;
  readonly replyTo?: string;
}

function absenceLines(input: AbsenceEmailInput): string[] {
  const name = input.candidateName?.trim();
  const contact = input.replyTo?.trim();
  return [
    name ? `Bonjour ${name},` : 'Bonjour,',
    '',
    `Nous vous attendions le ${input.missedDayLabel} pour votre entretien, et nous n'avons pas pu échanger avec vous.`,
    '',
    contact
      ? `Si le poste vous intéresse toujours, écrivez-nous à ${contact} et nous conviendrons d'une autre date.`
      : 'Si le poste vous intéresse toujours, répondez à ce message et nous conviendrons d’une autre date.',
    '',
    'Si ce n’est plus le cas, vous pouvez ignorer ce message.',
    `L'équipe ${COMPANY_NAME}`,
  ];
}

export function buildAbsenceEmail(input: AbsenceEmailInput): InterviewEmail {
  return {
    subject: `Entretien ${COMPANY_NAME} du ${input.missedDayLabel} — souhaitez-vous le reprogrammer ?`,
    body: absenceLines(input).join('\n'),
  };
}
