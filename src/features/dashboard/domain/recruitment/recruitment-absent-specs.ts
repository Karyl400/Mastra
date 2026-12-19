import type { RecruitmentMetricSpec } from './recruitment-metric-specs';
import { absent } from './recruitment-source';

export const RECRUITMENT_ABSENT_SPECS: readonly RecruitmentMetricSpec[] = [
  {
    key: 'recruitment.applications',
    label: 'Candidatures reçues',
    unit: 'count',
    source: absent(
      'no_mechanism',
      'Marcel ne lit aucune boîte mail : une candidature reçue par email n’entre nulle part dans le produit.',
      'Une réception des candidatures (boîte dédiée ou formulaire) qui les enregistre, avec le classement.',
    ),
  },
  {
    key: 'recruitment.candidateReplies',
    label: 'Candidats ayant confirmé leur présence',
    unit: 'percent',
    source: absent(
      'no_mechanism',
      'L’email demande de répondre à la personne qui recrute, par son adresse : la réponse arrive dans sa boîte, jamais chez Marcel.',
      'Un lien de confirmation dans l’email, ou la lecture de la boîte de réponse.',
    ),
  },
  {
    key: 'recruitment.noShows',
    label: 'Candidats absents',
    unit: 'count',
    source: absent(
      'not_persisted',
      'Le recruteur peut signaler une absence, mais la table des avis ne connaît que les statuts « demandé », « répondu » et « refusé » : rien ne distingue une absence.',
      'Un statut ou une colonne dédiée écrite au moment du signalement.',
    ),
  },
  {
    key: 'recruitment.slots',
    label: 'Créneaux réservés par les candidats',
    unit: 'count',
    source: absent(
      'no_mechanism',
      'Le candidat ne choisit pas son créneau : la date est fixée par le recruteur dans sa demande.',
      'La réservation par lien (lot suivant), avec retrait du créneau pris.',
    ),
  },
];
