export type Kind = 'sensitive' | 'composite' | 'single';
export type MultiCase = readonly [text: string, kind: Kind];

export const MULTI_DEV: readonly MultiCase[] = [
  ['Résume le canal engineering et envoie-le à Chidi', 'sensitive'],
  ['Fais la synthèse du canal management puis écris à Bola', 'sensitive'],
  ["Dis-moi ce qui s'est dit sur Kafka et préviens Dayo", 'sensitive'],
  ["Cherche ce qu'Ada a écrit sur le budget, ensuite envoie-lui un email", 'sensitive'],
  ["Résume general, puis transmets le résumé à l'équipe", 'sensitive'],
  ["Qu'a-t-on décidé pour le staging ? Envoie la réponse à Max", 'sensitive'],
  ['Fais le point sur le canal engineering et notifie Léa', 'sensitive'],
  ["Résume ce qui s'est dit hier pour l'envoyer à Chidi", 'sensitive'],
  ['Génère le guide en PDF et programme un rappel pour lundi', 'composite'],
  ['Marque mon parcours comme terminé et envoie un email à Ada', 'composite'],
  ['Convoque le candidat jeudi et prévient Bola', 'composite'],
  ['Rédige une lettre de bienvenue et envoie-la à Léa', 'composite'],
  ['Programme un rappel pour mardi et génère l’attestation', 'composite'],
  ['Invite Jade dans general, puis écris-lui pour la prévenir', 'composite'],
  ['Prépare le guide d’accueil et convoque un candidat vendredi', 'composite'],
  ['Envoie un email à Bola et à Chidi', 'single'],
  ['Résume le canal engineering et le canal general', 'single'],
  ['Programme un rappel pour lundi et un autre pour mardi', 'single'],
  ['Crée la fiche de Sam puis invite-le dans engineering', 'single'],
  ['Génère le guide en PDF et en Word', 'single'],
  ['Prépare le guide et marque mon parcours comme terminé', 'single'],
  ["Qui s'occupe du backend et qui connaît Kafka ?", 'single'],
  ['Écris à Ada, puis écris à Max', 'single'],
  ['Envoie-moi le guide en PDF par email', 'single'],
];
