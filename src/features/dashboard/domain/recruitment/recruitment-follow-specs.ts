import type { RecruitmentMetricSpec } from './recruitment-metric-specs';
import { derived } from './recruitment-source';

const SENT = ['sent_interview'];

export const RECRUITMENT_FOLLOW_SPECS: readonly RecruitmentMetricSpec[] = [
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
];
