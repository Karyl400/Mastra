export type RoutedAgentId =
  | 'onboardingOrchestrator'
  | 'notificationAgent'
  | 'knowledgeAgent'
  | 'recruitmentAgent'
  | 'researchAgent';

export const ROUTING_EXEMPLARS: Record<RoutedAgentId, readonly string[]> = {
  onboardingOrchestrator: [
    "Prépare le guide d'accueil de Bola en PDF",
    'Montre-moi la fiche de Chidi',
    'Marque mon parcours comme terminé',
    'Retrouve le collègue dont l’adresse est dayo@example.test',
    'Invite Bola dans le canal engineering',
    'Génère une lettre de bienvenue pour la nouvelle recrue',
    'Où en est mon intégration ?',
    "Quelles sont les étapes du parcours d'accueil ?",
    'Crée le profil du nouvel arrivant',
    'Fais-moi une attestation de présence en Word',
  ],
  notificationAgent: [
    'Envoie un email à Chidi pour décaler la réunion',
    'Programme un rappel pour lundi matin',
    'Préviens Bola que son parcours démarre demain',
    "Rappelle-moi vendredi d'envoyer le rapport",
    "Qu'est-ce qu'on a envoyé à Dayo cette semaine ?",
    'Écris à Ada pour la remercier',
    "Dis à l'équipe que le bureau ferme tôt jeudi",
    'Mets-moi un rappel pour le 3 décembre',
    'Notifie Chidi de la nouvelle procédure',
    "Envoie-lui un message pour confirmer l'horaire",
  ],
  knowledgeAgent: [
    "Résume ce qui s'est dit dans le canal engineering",
    "Qui s'occupe du backend ?",
    'Qui connaît bien Kafka ?',
    "Qu'a-t-on décidé pour le budget ?",
    'Quels sont les canaux dont je fais partie ?',
    "Qu'est-ce que Bola a dit sur la migration ?",
    'Cherche ce qu’on a écrit sur le staging',
    "À qui je demande pour l'accès à Zendesk ?",
    'Y a-t-il eu un blocage cette semaine sur le projet ?',
    "Rappelle-moi ce qui s'est passé hier dans #general",
  ],
  recruitmentAgent: [
    "Envoie une invitation d'entretien à candidat@example.test pour jeudi à 14h",
    'Convoque la candidate pour un entretien lundi prochain',
    'Prépare un email de convocation pour un candidat développeur',
    'Planifie un entretien avec le candidat vendredi 10h',
    "Invite ce candidat à passer l'entretien en visio",
    'Écris au candidat pour lui proposer un entretien mardi',
    'Programme la rencontre avec la candidate au bureau',
    "Envoie l'invitation à l'entretien de recrutement",
    'Propose un créneau à un candidat externe',
    "Un entretien d'embauche avec Sam le 12, à 9h",
  ],
  researchAgent: [
    "Quel temps fait-il à Abidjan aujourd'hui ?",
    'Trouve-moi le cours actuel du franc CFA face à l’euro',
    'Cherche les horaires du vol Cotonou Paris de demain',
    'Quelle est la dernière version stable de Node.js ?',
    "Qui a gagné le match d'hier soir ?",
    'Donne-moi la capitale du Burkina Faso et sa population',
    'Quelles sont les nouveautés de la dernière mise à jour de Slack ?',
    "Que dit la loi béninoise sur la durée d'un contrat d'essai ?",
    'Look up le fuseau horaire de Nairobi',
    'Combien coûte un abonnement Notion pour une petite équipe ?',
    'Quel est le taux de change de la livre sterling ce matin ?',
    'Donne-moi le résultat du dernier match de la CAN',
    "Quelle est l'actualité du jour sur l'économie africaine ?",
  ],
};
