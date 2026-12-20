import type { MetricSource, MetricUnit } from '../value-objects/metric';
import { RECRUITMENT_ABSENT_SPECS } from './recruitment-absent-specs';
import { RECRUITMENT_FOLLOW_SPECS } from './recruitment-follow-specs';
import { derived } from './recruitment-source';

export interface RecruitmentMetricSpec {
  readonly key: string;
  readonly label: string;
  readonly unit: MetricUnit;
  readonly source: MetricSource;
}

const SENT = ['sent_interview'];

export const RECRUITMENT_METRIC_SPECS: readonly RecruitmentMetricSpec[] = [
  {
    key: 'recruitment.upcoming',
    label: 'Entretiens à venir',
    unit: 'count',
    source: derived(SENT),
  },
  {
    key: 'recruitment.next7Days',
    label: 'Entretiens dans les 7 jours',
    unit: 'count',
    source: derived(SENT),
  },
  {
    key: 'recruitment.sent',
    label: 'Invitations envoyées (30 j)',
    unit: 'count',
    source: derived(SENT, 'Une ligne par invitation confirmée par un « oui ».'),
  },
  {
    key: 'recruitment.pending',
    label: 'Invitations en attente d’un « oui »',
    unit: 'count',
    source: derived(
      ['pending_interview_email'],
      'Les préparations expirées sont purgées chaque jour.',
    ),
  },
  {
    key: 'recruitment.requesters',
    label: 'Recruteurs actifs (30 j)',
    unit: 'count',
    source: derived(SENT),
  },
  {
    key: 'recruitment.slots',
    label: 'Créneaux réservés par les candidats (30 j)',
    unit: 'percent',
    source: derived(
      ['interview_slot', 'interview_offer'],
      'Rapporté aux créneaux proposés dans la même période.',
    ),
  },
  {
    key: 'recruitment.positions',
    label: 'Postes les plus recrutés (30 j)',
    unit: 'count',
    source: derived(SENT),
  },
  {
    key: 'recruitment.perDay',
    label: 'Entretiens par jour (14 jours)',
    unit: 'count',
    source: derived(SENT, 'Jours en UTC.'),
  },
  ...RECRUITMENT_FOLLOW_SPECS,
  ...RECRUITMENT_ABSENT_SPECS,
];
