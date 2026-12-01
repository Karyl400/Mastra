import type { Case } from './must';

export const NEAR_MISS: readonly Case[] = [
  // recruitmentAgent
  [
    'Envoie un email à Dayo pour le convoquer à un entretien jeudi à 14h, il postule au poste de développeur',
    'recruitmentAgent',
  ],
  [
    "Peux-tu écrire à la candidate Bola pour lui proposer un créneau d'entretien mardi matin ?",
    'recruitmentAgent',
  ],
  [
    'prepare la convocation pour Chidi, candidat backend, entretien vendredi 10h en visio',
    'recruitmentAgent',
  ],
  [
    "Rédige le mail d'invitation à l'entretien pour Ada Okoro (candidate externe, poste de comptable)",
    'recruitmentAgent',
  ],
  [
    'Pouvez-vous envoyer un message à ce postulant, dayo.test@exemple.com, pour confirmer son entretien lundi à 9h ?',
    'recruitmentAgent',
  ],
  [
    'ecris a la personne qui a postule pour le poste de designer, convoque la jeudi prochain a 15h',
    'recruitmentAgent',
  ],
  [
    "Je voudrais inviter Bola à passer un entretien dans nos locaux, mercredi 16h, elle n'est pas encore chez nous",
    'recruitmentAgent',
  ],
  [
    "Envoie-lui l'invitation pour son entretien d'embauche de demain, c'est un candidat que je n'ai jamais rencontré",
    'recruitmentAgent',
  ],
  [
    "Convoque Chidi pour un entretien technique le 12 à 11h, il vient de l'extérieur",
    'recruitmentAgent',
  ],
  [
    'Prépare un email pour le candidat Dayo : entretien final avec la direction vendredi 17h',
    'recruitmentAgent',
  ],
  [
    'Mail de convocation pour une candidate, Ada, entretien RH lundi 8h30, adresse ada.cand@exemple.com',
    'recruitmentAgent',
  ],
  [
    "Tu peux préparer l'email d'entretien du candidat qui postule en marketing ? Bola, jeudi 13h",
    'recruitmentAgent',
  ],

  // notificationAgent
  [
    'Envoie un email à Chidi pour lui dire que la réunion de demain est décalée à 15h',
    'notificationAgent',
  ],
  ["rappelle-moi demain matin d'envoyer le rapport à la compta", 'notificationAgent'],
  ['Programme un rappel pour Ada lundi : remettre sa fiche de congés', 'notificationAgent'],
  ["Qu'est-ce qu'on a envoyé à Dayo cette semaine ?", 'notificationAgent'],
  ["Montre-moi l'historique des messages envoyés à Bola", 'notificationAgent'],
  ['Écris à Chidi sur Slack que sa demande de matériel est validée', 'notificationAgent'],
  ['Dis a Ada par message que le bureau 12 est pret pour elle', 'notificationAgent'],
  ["Est-ce que Bola a bien reçu l'email de bienvenue d'hier ?", 'notificationAgent'],
  ['Peux-tu prévenir Dayo par mail que son accès VPN est activé ?', 'notificationAgent'],
  ['rappel vendredi à 9h : relancer Chidi pour les congés', 'notificationAgent'],
  [
    "Envoie un petit mot à Ada, elle fête ses deux ans dans l'équipe, pour la féliciter",
    'notificationAgent',
  ],
  ['Pourriez-vous me rappeler jeudi de valider la commande de Bola ?', 'notificationAgent'],

  // knowledgeAgent
  ["Rappelle-moi ce qui s'est décidé hier dans #produit à propos du lancement", 'knowledgeAgent'],
  ["Retrouve ce qu'a écrit Chidi dans #engineering la semaine dernière", 'knowledgeAgent'],
  ["Qu'a dit Ada sur la migration de la base ?", 'knowledgeAgent'],
  ['Fais-moi un résumé de #general depuis lundi', 'knowledgeAgent'],
  ["Qui s'y connaît en comptabilité fournisseurs ici ?", 'knowledgeAgent'],
  ['qui gere le support client en ce moment ?', 'knowledgeAgent'],
  [
    "On avait décidé quoi pour le budget formation ? Je ne retrouve plus l'échange",
    'knowledgeAgent',
  ],
  ['Liste-moi les canaux auxquels je peux accéder', 'knowledgeAgent'],
  ["Qu'est-ce que Bola a répondu au sujet du fournisseur dans le fil d'hier ?", 'knowledgeAgent'],
  ['Y a-t-il un canal dédié aux questions RH ? Lequel ?', 'knowledgeAgent'],
  ['De quoi on a parlé avec Dayo dans #ops mardi dernier ?', 'knowledgeAgent'],
  [
    "Qui pourrait m'aider sur Kubernetes, quelqu'un dans l'équipe l'a déjà fait ?",
    'knowledgeAgent',
  ],

  // onboardingOrchestrator
  ["Retrouve la fiche de Chidi, j'ai besoin de sa date d'arrivée", 'onboardingOrchestrator'],
  ['Génère-moi une attestation de travail en PDF pour Ada', 'onboardingOrchestrator'],
  ['Prépare la lettre de bienvenue de Dayo en Word', 'onboardingOrchestrator'],
  ["Retrouve l'employé dont l'email est bola@exemple.com", 'onboardingOrchestrator'],
  ["Ajoute Chidi au canal #engineering, il vient d'arriver", 'onboardingOrchestrator'],
  ["Où en est le parcours d'intégration d'Ada ?", 'onboardingOrchestrator'],
  ["cree le guide d'accueil pour Bola, format pdf", 'onboardingOrchestrator'],
  ["Peux-tu inviter Dayo dans #design ? C'est un nouveau collègue", 'onboardingOrchestrator'],
  [
    "J'ai besoin du poste et du service de Chidi, qu'est-ce que dit son dossier ?",
    'onboardingOrchestrator',
  ],
  [
    'Envoie-moi en PDF le guide pour la nouvelle recrue Ada, déjà embauchée',
    'onboardingOrchestrator',
  ],
  [
    "Qui est la personne avec l'adresse dayo.eze@exemple.com ? Donne-moi son profil",
    'onboardingOrchestrator',
  ],
  ["Vérifie si Bola a terminé son profil d'intégration", 'onboardingOrchestrator'],
];
