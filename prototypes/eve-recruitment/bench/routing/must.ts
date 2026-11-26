import type { AgentId } from './exemplars';

export type Case = readonly [text: string, expected: AgentId, sticky?: AgentId];

export const MUST: readonly Case[] = [
  ["Envoie un email d'entretien à jean@example.test pour le 20 août à 14h", 'recruitmentAgent'],
  ["Résume ce qui s'est dit dans #kisso-hq", 'knowledgeAgent'],
  ["Qui s'occupe du backend ?", 'knowledgeAgent'],
  ['Qui peut créer un employé ?', 'onboardingOrchestrator'],
  ["Tu peux retrouver l'employé dont l'email est dayo@example.test ?", 'onboardingOrchestrator'],
  ['Génère-moi le guide en PDF', 'onboardingOrchestrator', 'notificationAgent'],
  ['Par email', 'onboardingOrchestrator', 'onboardingOrchestrator'],
  ['oui', 'recruitmentAgent', 'recruitmentAgent'],
  ['Programme un rappel pour lundi', 'notificationAgent'],
  ['Envoie un email à Chidi pour dire que la réunion est décalée', 'notificationAgent'],
];
