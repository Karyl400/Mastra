import { ESCALATION_CONTACT } from '../../../../../shared/escalation';

const DATE_HINT = 'Redemande la nouvelle date, et n’en invente aucune.';

export const RESCHEDULE_REFUSALS = {
  forbidden: `Seul ${ESCALATION_CONTACT} peut déplacer un entretien. Dis-le simplement, sans t'excuser, et ne propose aucun autre moyen de le faire.`,
  no_slack_context:
    'Cette action doit être demandée depuis Slack — je ne peux pas afficher la confirmation ailleurs.',
  not_found:
    "Je n'ai aucun entretien à venir enregistré pour cette adresse. Dis-le simplement, ne devine rien et propose seulement d'en préparer une nouvelle invitation.",
  same_date: 'La nouvelle date est la même que l’actuelle. Dis-le simplement.',
  invalid_date: `La nouvelle date n'est pas lisible. ${DATE_HINT}`,
  date_in_past: 'Cette date est déjà passée. Vérifie le jour ET l’année, puis redemande.',
  date_too_far: 'Cette date est à plus d’un an. Vérifie l’année, puis redemande.',
  post_failed: "Je n'ai pas pu afficher la confirmation. Rien n'a été envoyé.",
  already_prepared:
    'Un déplacement a déjà été préparé pour ce message. Dis-le simplement, et invite la personne à te redemander dans un message séparé.',
} as const;
