import type { MetricSource, MetricUnit } from '../value-objects/metric';
import { RECRUITMENT_ABSENT_SPECS } from './recruitment-absent-specs';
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
    key: 'recruitment.reminderRate',
    label: 'Invitations avec rappel demandé',
    unit: 'percent',
    source: derived(SENT),
  },
  {
    key: 'recruitment.reminderDone',
    label: 'Rappels déjà partis',
    unit: 'percent',
    source: derived(SENT, 'Rapporté aux seules invitations qui demandaient un rappel.'),
  },
  {
    key: 'recruitment.calendarRate',
    label: 'Invitations avec événement Agenda',
    unit: 'percent',
    source: derived(
      SENT,
      'Reste à 0 tant que les identifiants Google Agenda ne sont pas posés : ce n’est pas une panne.',
    ),
  },
  {
    key: 'recruitment.feedbackRate',
    label: 'Avis recueillis',
    unit: 'percent',
    source: derived(['interview_feedback'], 'Rapporté aux demandes d’avis envoyées.'),
  },
  {
    key: 'recruitment.feedbackDeclined',
    label: 'Avis refusés par le recruteur',
    unit: 'count',
    source: derived(['interview_feedback']),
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
  ...RECRUITMENT_ABSENT_SPECS,
];
