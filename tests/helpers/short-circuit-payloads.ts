import { FILE_SHARE_SUBTYPE } from '../../src/features/notification/domain/services/deterministic-replies';

export interface ShortCircuitPayload {
  readonly text: string;
  readonly subtype?: string;
  readonly isDirectMessage?: boolean;
}

export const SHORT_CIRCUIT_PAYLOADS: Readonly<Record<string, ShortCircuitPayload>> = {
  bare_greeting: { text: 'bonjour' },
  file_attachment: { text: '', subtype: FILE_SHARE_SUBTYPE },
  no_textual_content: { text: '👍' },
  over_length: { text: 'x'.repeat(9000) },
  distress: { text: 'je ne vais pas bien du tout, je suis au bout' },
  // ⚠️ Le seul de la table dont la reconnaissance exige un critère NON textuel entrant
  // dans la décision. En canal, la vérification exposerait à des témoins ce qui manque
  // au dossier de quelqu'un d'autre — même asymétrie que le formulaire lui-même.
  // ⚠️ Le DIXIÈME, ajouté le 2026-08-25. Il refuse d'exécuter la moitié d'une demande à
  // trois volets — donc il ne coûte AUCUN token, donc il doit être ici. L'oublier ferait
  // refuser au quota un message que le produit décline gratuitement : le défaut mesuré
  // trois fois déjà (« bonjour », `profile_done`, le « oui » d'un email en attente).
  too_many_intents: {
    text: 'résume <#C0BMLKC4S5T|kisso-hq> et rappelle-moi jeudi de le relire et génère le guide en PDF et envoie un email et crée un dossier et retrouve Awa',
  },
  // ⚠️ Le ONZIÈME, ajouté le 2026-08-25 sur recommandation du propriétaire : « en cas de
  // confusion dans la requête, clarifier plutôt, et attendre la confirmation avant
  // d'exécuter ». Il ne coûte aucun token, donc il doit figurer ici.
  chain_refers_back: {
    text: 'résume <#C0BMLKC4S5T|kisso-hq> et envoie ça à recrue@exemple.com par email',
  },
  profile_done: { text: "c'est fait", isDirectMessage: true },
  erasure_request: { text: "oublie ce que je t'ai dit" },
  pin_fact: { text: 'souviens-toi que je suis basé à Lagos' },
  profile_form_request: { text: 'je veux compléter mon profil' },
  // ⚠️ Le DOUZIÈME, ajouté le 2026-08-25. Premier geste RÉVERSIBLE du produit : jusque-là
  // Marcel savait poser un rappel et jamais le reprendre, et la seule sortie était
  // « repasse me le demander » — le verdict que le propriétaire avait déjà rejeté.
  cancel_reminder: { text: 'annule le rappel de jeudi' },
};
