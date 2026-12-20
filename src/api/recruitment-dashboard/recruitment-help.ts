export const RECRUITMENT_HELP: Readonly<Record<string, readonly [string, string]>> = {
  'recruitment.upcoming': ['Les entretiens déjà confirmés qui n’ont pas encore eu lieu.', ''],
  'recruitment.next7Days': [
    'Les entretiens prévus dans la semaine qui vient.',
    'Vérifie que chaque recruteur concerné est bien disponible.',
  ],
  'recruitment.pending': [
    'Des invitations que Marcel a préparées mais que le recruteur n’a pas encore validées.',
    'Si le nombre reste élevé, rappelle aux recruteurs de répondre « oui » ou « non » dans Slack. Les préparations oubliées s’effacent seules.',
  ],
  'recruitment.sent': [
    'Les invitations réellement envoyées aux candidats, après le « oui » du recruteur.',
    '',
  ],
  'recruitment.requesters': [
    'Le nombre de recruteurs différents qui ont envoyé au moins une invitation.',
    '',
  ],
  'recruitment.slots': [
    'La part des créneaux proposés aux candidats que ceux-ci ont réellement réservés avec leur lien.',
    'Si le chiffre est bas, propose plus de créneaux ou relance les candidats.',
  ],
  'recruitment.positions': ['Les postes pour lesquels il y a eu le plus d’invitations.', ''],
  'recruitment.reminderRate': [
    'La part des invitations où le recruteur a demandé un rappel automatique la veille.',
    '',
  ],
  'recruitment.reminderDone': [
    'Les rappels déjà envoyés aux candidats.',
    'Si ce nombre reste à zéro alors que des entretiens approchent, préviens l’équipe technique.',
  ],
  'recruitment.calendarRate': [
    'La part des invitations accompagnées d’un événement dans l’agenda Google.',
    'Un chiffre bas veut dire que la liaison avec l’agenda n’est pas encore active.',
  ],
  'recruitment.feedbackRate': [
    'La part des entretiens passés pour lesquels l’avis du recruteur a été recueilli.',
    'Si le chiffre est bas, demande aux recruteurs de répondre quand Marcel leur réclame leur avis.',
  ],
  'recruitment.feedbackDeclined': [
    'Les cas où le recruteur a choisi de ne pas donner son avis.',
    '',
  ],
};
