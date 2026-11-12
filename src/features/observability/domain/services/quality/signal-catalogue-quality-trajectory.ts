import type { SignalDefinition } from '../../value-objects/signal';
import { RUNS_SOURCE as RUNS } from '../kit/signal-catalogue-kit';

export const QUALITY_TRAJECTORY_SIGNALS: readonly SignalDefinition[] = [
  {
    id: 'trajectory_checks',
    layer: 'service',
    tab: 'quality',
    filterableBy: ['agent', 'link', 'surface'],
    label: 'Contrôles de trajectoire',
    question: 'Quelle part des tours rate l’outil exigé, boucle ou voit un outil lever ?',
    owner: 'developer',
    frequency: 'per_message',
    window: '7d',
    unit: 'percent',
    minSample: 20,
    thresholds: {
      warn: 10,
      critical: 25,
      direction: 'above',
      justification: 'Signal de tri, provisoire : à recalibrer après deux semaines de traces.',
    },
    persistence: 1,
    action: 'Lire `detail` : quelle règle domine.',
    source: { from: RUNS },
  },
  {
    id: 'ungrounded_entities',
    layer: 'service',
    tab: 'quality',
    filterableBy: ['agent', 'link', 'surface'],
    label: 'Entités non ancrées',
    question:
      'Quelle part des réponses cite un email, une date, un nombre ou un canal absent des résultats d’outil ?',
    owner: 'developer',
    frequency: 'per_message',
    window: '7d',
    unit: 'percent',
    minSample: 10,
    thresholds: {
      warn: 10,
      critical: 25,
      direction: 'above',
      justification:
        'Un contrôle sans modèle ; il compte aussi des faits venus de l’historique, d’où un seuil large.',
    },
    persistence: 1,
    action: 'Relire les tours signalés.',
    source: { from: RUNS },
  },
  {
    id: 'rephrasings',
    layer: 'service',
    tab: 'quality',
    filterableBy: ['agent', 'link', 'surface'],
    label: 'Reformulations',
    question: 'Combien de messages suivent de près un autre sans qu’un outil agisse ?',
    owner: 'developer',
    frequency: 'per_message',
    window: '7d',
    unit: 'percent',
    minSample: 20,
    thresholds: {
      warn: 15,
      critical: 30,
      direction: 'above',
      justification:
        'Signal de tri, affiché comme tel : une reformulation dit souvent « tu ne m’as pas compris ».',
    },
    persistence: 1,
    action: 'Lire le fil (le manager seul y a accès).',
    source: { from: RUNS },
  },
];
