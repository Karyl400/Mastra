import type { InterviewConfirmationPresenter } from '../../domain/ports/interview-confirmation.presenter';

export const slackInterviewConfirmationPresenter: InterviewConfirmationPresenter = {
  buildConfirmationText: (input) => buildInterviewConfirmText(input),
};

export function buildInterviewConfirmText(input: {
  payload: { to: string; candidateName?: string; reminder?: boolean };
  humanReadableDate: string;
  subject: string;
  body: string;
}): string {
  const nom = input.payload.candidateName?.trim();
  const destinataire = nom ? `${nom} (${input.payload.to})` : input.payload.to;

  return [
    `Voici l’email que je peux envoyer à *${destinataire}*, pour le *${input.humanReadableDate}*.`,
    '',
    `*Objet* — ${input.subject}`,
    '',
    input.body,
    '',
    ...reminderNotice(input.payload.reminder),
    `Veux-tu que je l’envoie à ${input.payload.to} ? *Cet envoi est définitif.* Réponds « oui » ou « non ».`,
  ].join('\n');
}

function reminderNotice(reminder: boolean | undefined): string[] {
  return reminder === false
    ? []
    : [
        '_Un court rappel partira aussi au candidat le matin de la veille : ton « oui » vaut pour les deux. Pour ne pas l’envoyer, réponds « non » et redemande avec « sans rappel »._',
        '',
      ];
}
