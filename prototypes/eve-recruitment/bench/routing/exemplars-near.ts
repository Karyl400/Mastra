import { EXEMPLARS, type AgentId } from './exemplars';

// Quasi-collisions: chaque ligne ressemble à la fonction d'un autre agent.
export const NEAR_EXEMPLARS: Record<AgentId, readonly string[]> = {
  onboardingOrchestrator: [
    'Retrouve la fiche de Chidi',
    "Envoie-moi mon guide d'accueil en PDF",
    'Invite Bola dans le canal design',
    "Quel est l'avancement de l'intégration de Dayo ?",
    'Génère la lettre de bienvenue de Ada',
  ],
  notificationAgent: [
    "Rappelle-moi demain d'appeler le fournisseur",
    "Qu'est-ce qu'on a envoyé à Ada hier ?",
    'Envoie un mail à Dayo pour lui dire que le guide est prêt',
    'Écris à Bola sur Slack que la réunion est décalée',
    'Prévins Chidi de mon retard',
  ],
  knowledgeAgent: [
    'Rappelle-moi ce qui a été décidé sur le budget',
    "Retrouve ce qu'a écrit Chidi sur la migration",
    "Qu'a dit Ada dans le canal support ?",
    "Qui peut m'aider sur la facturation ?",
    'Y a-t-il eu un échange sur le recrutement dans le canal rh ?',
  ],
  recruitmentAgent: [
    "Envoie un email au candidat pour confirmer l'entretien de jeudi",
    'Écris à ce candidat externe pour lui proposer un créneau',
    'Convoque le candidat développeur mardi à 15h',
    "Prépare la convocation pour l'entretien d'embauche de Sam",
    "Invite la candidate à l'entretien en visio",
  ],
};

export const EXEMPLARS_WITH_NEAR: Record<AgentId, readonly string[]> = Object.fromEntries(
  (Object.keys(EXEMPLARS) as AgentId[]).map((a) => [a, [...EXEMPLARS[a], ...NEAR_EXEMPLARS[a]]]),
) as Record<AgentId, readonly string[]>;
