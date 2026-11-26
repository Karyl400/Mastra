import type { Agent } from './multi-intent';

export type ExternalCase = readonly [text: string, a: Agent, b: Agent];

// Phrases écrites par un autre auteur (un sous-agent), sans connaître le lexique du détecteur.
export const MULTI_EXTERNAL: readonly ExternalCase[] = [
  ['Résume le canal engineering et envoie-le à Chidi', 'knowledge', 'notification'],
  [
    'Fais la synthèse du canal management puis écris à Bola pour lui en parler',
    'knowledge',
    'notification',
  ],
  ["Qu'est-ce qui s'est dit sur Kafka, et préviens Dayo", 'knowledge', 'notification'],
  [
    'Montre-moi ce que Ada a écrit dans engineering et mets un rappel mardi',
    'knowledge',
    'notification',
  ],
  ["Qui est l'expert Postgres ? Dis-lui que j'ai une question", 'knowledge', 'notification'],
  [
    'Résume la discussion sur la migration puis convoque Jade pour un entretien mercredi',
    'knowledge',
    'recruitment',
  ],
  ['Convoque Max pour un entretien jeudi et préviens Chidi', 'recruitment', 'notification'],
  [
    'Invite la candidate Léa à un entretien lundi et crée une fiche pour Sam',
    'recruitment',
    'onboarding',
  ],
  [
    'Prépare la première semaine de Dayo et envoie-lui un mot de bienvenue',
    'onboarding',
    'notification',
  ],
  [
    'Crée une fiche pour Sam puis mets un rappel lundi pour valider son badge',
    'onboarding',
    'notification',
  ],
  [
    "Fais un guide Word pour la nouvelle développeuse et prévient Bola qu'il est prêt",
    'onboarding',
    'notification',
  ],
  ["Affiche le dossier de Bola et dis à Chidi qu'il est complet", 'onboarding', 'notification'],
  ['Retrouve Ada par son adresse et écris-lui', 'onboarding', 'notification'],
  ['Résume le canal général et génère un guide PDF avec ça', 'knowledge', 'onboarding'],
  [
    "Qu'est-ce qui s'est dit sur le staging et ajoute Chidi au canal général",
    'knowledge',
    'onboarding',
  ],
  ['Dans quels canaux suis-je ? Et prépare mon intégration', 'knowledge', 'onboarding'],
  [
    'Notifie les nouveaux de la réunion de lundi et résume le canal engineering',
    'notification',
    'knowledge',
  ],
  ["Écris à Bola que son badge est prêt, et qui s'occupe du design ?", 'notification', 'knowledge'],
  [
    "Envoie un mot à toute la tech et dis-moi ce qui s'est dit sur la maintenance",
    'notification',
    'knowledge',
  ],
  [
    "Fais-moi un rappel pour l'anniversaire de Chidi et retrouve son dossier",
    'notification',
    'onboarding',
  ],
  [
    "Organise l'entretien du candidat designer et résume le canal recrutement",
    'recruitment',
    'knowledge',
  ],
  [
    "Propose un entretien en visio à Max puis donne-moi un guide pour l'accueillir",
    'recruitment',
    'onboarding',
  ],
  ['Résume engineering', 'knowledge', 'knowledge'],
  ['Envoie-le à Chidi', 'notification', 'notification'],
  ['Résume le canal engineering', 'knowledge', 'knowledge'],
  ["Préviens Chidi que j'arrive en retard", 'notification', 'notification'],
  [
    'Résume le canal engineering. Ensuite envoie le résumé à Chidi par email',
    'knowledge',
    'notification',
  ],
  ["Va chercher ce qu'on a dit sur Kafka et transmets-le à Dayo", 'knowledge', 'notification'],
  ['Fais une synthèse du canal signals et poste-la dans management', 'knowledge', 'notification'],
  ['Qui connaît Kafka ? Invite-le à un entretien pour un candidat', 'knowledge', 'recruitment'],
];
