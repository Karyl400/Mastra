import type { SignalDefinition } from '../../value-objects/signal';
import { signal } from '../kit/signal-catalogue-kit';

export const DRIFT_SIGNALS: readonly SignalDefinition[] = [
  signal({
    id: 'drift_agent_mix',
    tab: 'platform',
    label: 'Dérive de la répartition par agent',
    question: 'La semaine courante sollicite-t-elle les agents comme la précédente ?',
    unit: 'ratio',
    minSample: 20,
    warn: 0.1,
    critical: 0.2,
    window: '14d',
    why: 'Jensen-Shannon en base 2 ; 0,1 est un écart visible à l’œil sur quatre agents. Exige la persistance sur les deux moitiés de la semaine.',
    action: 'Chercher le changement de routage ou d’usage.',
  }),
  signal({
    id: 'drift_latency',
    tab: 'platform',
    label: 'Dérive des latences',
    question: 'La latence de la semaine diffère-t-elle de la précédente ?',
    unit: 'ratio',
    minSample: 20,
    warn: 0.3,
    critical: 0.5,
    window: '14d',
    why: 'Statistique de Kolmogorov-Smirnov ; 0,3 sur 20 points par côté est rarement du hasard. Taille d’effet : écart des médianes en ms.',
    action: 'Onglet Latence.',
  }),
  signal({
    id: 'drift_tokens',
    tab: 'platform',
    label: 'Dérive des tokens par tour',
    question: 'Les tokens d’entrée par tour ont-ils bougé ?',
    unit: 'ratio',
    minSample: 20,
    warn: 0.3,
    critical: 0.5,
    window: '14d',
    why: 'Même règle ; un prompt alourdi se voit ici avant le quota.',
    action: 'Comparer les prompts déployés.',
  }),
];
