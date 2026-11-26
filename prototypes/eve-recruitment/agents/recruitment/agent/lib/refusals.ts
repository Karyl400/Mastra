import { ESCALATION_CONTACT } from '../../../../vendor/src/shared/escalation';

export const REFUSALS = {
  forbidden: `Seul ${ESCALATION_CONTACT} peut préparer une invitation à un entretien. Dis-le simplement, sans t'excuser, et ne propose aucun autre moyen de le faire.`,
  incomplete: "Il manque l'adresse du candidat ou la date. Demande-la, n'en invente aucune.",
  invalid_date: "La date n'est pas lisible. Redemande-la, et n'en invente aucune.",
  date_in_past: 'Cette date est déjà passée. Vérifie le jour ET l’année, puis redemande.',
  date_too_far: 'Cette date est à plus d’un an. Vérifie l’année, puis redemande.',
  link_domain_not_allowed:
    "Ce lien de visio n'est pas d'un service reconnu, donc je ne l'envoie pas. Propose une adresse physique, ou un lien Meet, Zoom ou Teams.",
} as const;

export const ALREADY_SENT_HINT =
  'Cette invitation est déjà partie dans ce tour. Ne la renvoie pas ; pour un second candidat, demande un message séparé.';
