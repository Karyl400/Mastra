export const REFUSED = {
  forbidden: {
    status: 'refused',
    reason: 'forbidden',
    hint: 'Seuls les recruteurs et le manager peuvent proposer des créneaux. Dis-le simplement, sans proposer d’autre moyen.',
  },
  no_slack_context: {
    status: 'refused',
    reason: 'no_slack_context',
    hint: 'Cette action doit être demandée depuis Slack.',
  },
  bad_slots: {
    status: 'refused',
    reason: 'bad_slots',
    hint: 'Un créneau est illisible, passé, trop lointain ou en double. Redemande les créneaux, et n’en invente aucun.',
  },
  link_domain_not_allowed: {
    status: 'refused',
    reason: 'link_domain_not_allowed',
    hint: 'Ce lien de visio n’est pas d’un service reconnu. Propose une adresse physique, ou un lien Meet, Zoom ou Teams.',
  },
  post_failed: {
    status: 'refused',
    reason: 'post_failed',
    hint: 'Je n’ai pas pu afficher les liens. Rien n’a été partagé, redemande.',
  },
  already_prepared: {
    status: 'refused',
    reason: 'already_prepared',
    hint: 'Les liens de ce message ont déjà été créés. Invite à redemander dans un message séparé.',
  },
} as const;

export const POSTED = {
  status: 'posted',
  hint: 'Les liens et les créneaux sont DÉJÀ affichés au demandeur. Réponds en une phrase : les liens sont au-dessus, et tu le préviens dès qu’un créneau est réservé. Ne recopie aucun lien.',
} as const;
