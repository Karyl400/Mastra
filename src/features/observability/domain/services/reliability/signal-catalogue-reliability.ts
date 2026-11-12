import type { SignalDefinition } from '../../value-objects/signal';
import { signal } from '../kit/signal-catalogue-kit';

export const RELIABILITY_SIGNALS: readonly SignalDefinition[] = [
  signal({
    id: 'link_failures',
    tab: 'reliability',
    label: 'Échecs par maillon et cause',
    question: 'Quel maillon tombe, et pourquoi ?',
    unit: 'count',
    minSample: 0,
    filterableBy: ['agent', 'surface'],
    action: 'Lire `breakdown` : quota, schéma, délai.',
  }),
  signal({
    id: 'fallbacks_per_turn',
    tab: 'reliability',
    label: 'Tours avec repli',
    question: 'Quelle part des tours a vu au moins un maillon tomber ?',
    unit: 'percent',
    minSample: 10,
    warn: 30,
    critical: 60,
    why: 'Même borne que `served_by_mix`.',
    filterableBy: ['agent', 'surface'],
    action: 'Sonder le maillon de tête.',
  }),
  signal({
    id: 'groq_schema_400',
    tab: 'reliability',
    label: 'Groq rejette en 400',
    question: 'Groq refuse-t-il un schéma d’outil ?',
    unit: 'count',
    minSample: 0,
    warn: 0,
    critical: 3,
    why: 'Piège `OpenAISchemaCompatLayer` : chaque champ facultatif devient obligatoire et Groq rejette en 400 (CLAUDE.md).',
    filterableBy: ['agent', 'surface'],
    action: 'Trouver l’outil, passer `strict: false`.',
  }),
];
