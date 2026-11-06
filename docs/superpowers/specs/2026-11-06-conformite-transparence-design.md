# Sous-projet A — Conformité et transparence

**Date :** 2026-11-06 · **Origine :** `reports/Analyse concurrentielle onboarding IA.md`, points 0 à 2
de la feuille de route. **Précède** le sous-projet B (abonnement aux messages de canaux), qui
augmente le volume de données envoyées aux fournisseurs de modèles.

## Pourquoi

D'après des sources secondaires, l'article 391 du Code du numérique béninois soumet tout
transfert de données personnelles hors CEDEAO à une autorisation préalable de l'APDP. Chaque
appel à Groq, Gemini ou Mistral porte aujourd'hui des noms et des adresses de salariés en clair :
`maskPii` ne masque que les **journaux**. Par ailleurs, depuis le 2026-08-21, le manager peut faire
relire les DM de chacun, et rien ne permet à la personne concernée de le savoir. Enfin,
`KNOWLEDGE_RETENTION_DAYS` n'a jamais été posée : rien n'est jamais purgé.

## Décisions prises avec le propriétaire

| Question | Décision |
|---|---|
| Périmètre de la pseudonymisation | Les personnes **connues** (annuaire + dossiers), plus tout email et tout numéro de téléphone. Pas de détection de noms inconnus. |
| Où pseudonymiser | À la **frontière du modèle** : un intergiciel AI SDK autour de chaque maillon de la chaîne. |
| Lectures de DM par le manager | Journalisées ; la personne les voit **à la demande** (« qu'as-tu sur moi ? »), sans message spontané. |
| Durée de conservation | **180 jours**. |
| Dossier APDP | Un **brouillon** dans le dépôt ; le dépôt auprès de l'APDP est un geste du propriétaire. |

## 1. Pseudonymisation à la frontière du modèle

### Emplacement

`src/shared/llm/pseudonymize/` (pur, sans framework) et un intergiciel posé dans
`makeModelChain` (`src/shared/llm/model-fallback.ts`), à côté de `withChainFailureLogging`, sur
**chacun des trois maillons**. Tout ce qui passe par la chaîne est couvert : les quatre agents, le
second rideau, et tout appelant futur. Il n'y a aucune liste de sources à tenir.

### Le dictionnaire

- Construit à partir de `slack_directory` (nom affiché, nom réel, email) et de `employees`
  (prénom, nom, email, téléphone), personnes non supprimées. Il est fourni par un port
  `PseudonymDirectory` (`listIdentities(): Promise<Identity[]>`), implémenté en infrastructure
  et injecté dans `makeModelChain`.
- Mis en cache par instance, pour 10 minutes. Une lecture en échec rend le dernier dictionnaire
  connu. Sans dictionnaire du tout, seuls les motifs (email, téléphone) s'appliquent, et une
  ligne `error` est journalisée. **On n'interrompt jamais un appel faute de dictionnaire** : le
  masquage par motif reste actif.
- Formes cherchées pour chaque personne : nom complet, nom complet inversé, nom affiché, nom
  réel, et le prénom **seul** s'il n'est porté que par une personne (un prénom partagé reste
  en clair plutôt que d'être attribué au mauvais pseudonyme).

### Le remplacement (aller)

- Il s'applique à toutes les parties texte du prompt : système, utilisateur, assistant, et
  contenus de résultats d'outils (sérialisés en JSON, parcourus valeur par valeur).
- Les formes sont triées de la plus longue à la plus courte. La comparaison se fait sur un texte
  plié (sans accents ni casse), avec les bornes `(?<![\p{L}\p{N}])…(?![\p{L}\p{N}])` et le
  drapeau `u`. C'est le piège `\b` en ASCII, déjà rencontré trois fois dans ce dépôt.
- Jetons : `Personne_N`, `Email_N`, `Tel_N`. Une table de correspondance est **propre à chaque
  appel** du modèle, et une même personne reçoit le même jeton sur toutes ses formes.
- Email : le motif actuel de `log-masking.ts`, réutilisé et non recopié. Téléphone : des suites
  d'au moins 8 chiffres, avec `+` facultatif, espaces et points tolérés. Les dates ISO et les
  identifiants de canal ou de message Slack sont exclus explicitement.

### La restauration (retour)

- Elle s'applique au texte rendu et aux **arguments d'appel d'outil** avant leur exécution par
  Mastra : `findPersonByName({ name: 'Personne_3' })` reçoit le vrai nom.
- **En flux** : Mastra appelle `doStream` même pour un `generate`. Les morceaux de texte sont
  restaurés avec une **retenue de fin** : une queue qui pourrait être le début d'un jeton
  (`/(Personne|Email|Tel)(_\d*)?$/` partiel) est gardée jusqu'au morceau suivant, puis vidée à
  la fin. L'appel d'outil est restauré sur sa forme complète (`tool-call`) ; les deltas
  `tool-input-delta` ne sont pas réémis tels quels.
- Un jeton inconnu de la table (inventé par le modèle) reste tel quel, et une ligne `warn` est
  journalisée.

### Ce qui ne change pas

`sanitizeAgentOutput`, le contrôle factuel des emails et la réconciliation FAIT/NARRATION
travaillent sur la réponse **restaurée**, donc sur les vraies valeurs, comme aujourd'hui.
La mémoire conversationnelle stocke le texte restauré.

### Coût

Zéro appel de modèle. Les jetons (`Personne_3`) comptent à peu près autant de tokens qu'un nom.

## 2. Avis de confidentialité

- Un texte écrit **une seule fois** dans `src/shared/privacy-notice.ts` (nouveau : n'existe pas encore), en mrkdwn, qui dit :
  - ce que Marcel garde : dossier, messages archivés, faits retenus, rappels ;
  - que le manager peut faire relire les DM ;
  - que des fournisseurs de modèles hors du Bénin traitent les messages, **pseudonymisés** ;
  - la durée de conservation (lue sur la même source que la purge) ;
  - les deux commandes « qu'as-tu sur moi ? » et « oublie ce que je t'ai dit ».
- Il est ajouté au DM d'arrivée (`welcome-blocks.ts`, appelé par `team-join.ts`).
- Personnes déjà présentes : `npm run privacy:notice` (`scripts/send-privacy-notice.mts`, nouveau : n'existe pas encore),
  **essai à blanc par défaut**, `--apply` pour envoyer. Il cible les membres vivants, hors bots,
  avec un DM ouvrable. L'envoi est noté dans `audit_logs` (`PRIVACY_NOTICE_SENT`) pour ne pas
  renvoyer deux fois le même avis.

## 3. « Qu'as-tu sur moi ? » — court-circuit déterministe

- Prédicat pur `src/shared/data-access-request.ts` (nouveau : n'existe pas encore), qui reconnaît un **acte de demande** (même
  discipline que `forget.ts`) : « qu'as-tu sur moi », « quelles données as-tu sur moi », « que
  sais-tu de moi », « mes données », « what do you know about me »… Il est vérifié sur un
  **corpus à deux colonnes** (demandes / non-demandes, par exemple « que sais-tu de React ? »).
- **DM uniquement.** En canal, il renvoie vers le DM : la réponse expose un dossier personnel.
- Il est placé dans `deterministic-replies.ts` et **ajouté au miroir `isAnsweredWithoutModel`**,
  avec une charge d'essai (le test du miroir l'exige). Zéro token, exempté du plafond
  quotidien, avant la frontière d'autorisation (c'est un droit, comme l'effacement).
- La réponse est assemblée par un service `buildDataAccessReport` dans la feature
  `conversation`, à partir de lectures en **compte** et en **champs**, jamais en contenu brut :
  - dossier : liste des champs renseignés avec leur valeur (c'est son propre dossier) ;
  - messages archivés : nombre, première et dernière date ;
  - faits retenus et faits épinglés : nombre (texte des épinglés, puisque la personne les a
    écrits) ;
  - rappels en attente, documents produits pour elle : nombre ;
  - **lectures de ses DM par d'autres** : date, lecteur, nombre de messages (section 4) ;
  - conservation de 180 jours, et la commande d'effacement.
- Une lecture en échec retire **sa** ligne et ajoute « (indisponible pour l'instant) ». On ne
  répond jamais « 0 » pour une donnée qu'on n'a pas pu lire (règle du tableau de bord).

## 4. Journal des lectures de mémoire d'autrui

- Nouvelle action `AUDIT_ACTIONS.memoryReadOther = 'MEMORY_READ_OTHER'`.
- Écrite dans les deux outils où `authorizeOtherMemoryRead` accorde une lecture **et** où des
  messages d'une autre personne sont effectivement rendus : `searchKnowledge` (branche autrui)
  et `getUserConversations`. Ce sont les deux sites d'appel relevés.
- `details` : `{ subjectSlackUserId, readerSlackUserId, tool, messageCount, channelKinds }`.
  **Jamais** de requête, d'extrait ou de texte. `actor_id` = le lecteur.
- Pas d'écriture si zéro message n'est rendu : rien n'a été lu.
- `await` sur l'écriture, mais un échec d'audit ne bloque pas la réponse (ligne `error`) : même
  convention que `auditAgentRun`.

## 5. Rétention

- Poser `KNOWLEDGE_RETENTION_DAYS=180` sur Vercel (production) et dans `.env.example`. Le code
  existe déjà (`pruneKnowledge`, appelé par le cron) et couvre `channel_messages` et
  `knowledge_facts`.
- Vérification après déploiement : le rapport du cron rend `enabled: true, days: 180`.
- L'avis (section 2) et le rapport d'accès (section 3) lisent la durée sur la **même**
  fonction que la purge, jamais sur un littéral.

## 6. Brouillon du dossier APDP

`docs/conformite/dossier-apdp.md`, marqué **BROUILLON — à vérifier sur le texte officiel** :

- registre des traitements : finalité, données, personnes concernées, durée, destinataires ;
- les trois transferts (Groq, Google, Mistral) : données envoyées **après pseudonymisation**,
  pays, garanties connues, politique de conservation des offres gratuites **à vérifier** ;
- les mesures : pseudonymisation, contrôle d'accès en base, journal des lectures, effacement,
  rétention ;
- les questions ouvertes : texte exact de l'article 391, position de l'APDP sur les
  fournisseurs de modèles, date de la loi 2020-35.

## Tests

- **Pseudonymisation** (unité) : formes et accents, prénom partagé, inversion, email et
  téléphone, dates et identifiants Slack non touchés, idempotence, résultats d'outils en JSON.
- **Restauration en flux** : un jeton coupé sur 2 ou 3 morceaux, un jeton inconnu, des
  arguments d'outil restaurés.
- **Intégration** : un vrai `Agent` Mastra sur un faux modèle (`MockLanguageModelV3` de
  `ai/test`). Le prompt reçu par le faux modèle ne contient **aucun** nom ni email du
  dictionnaire, l'outil reçoit le vrai nom, et le texte final contient le vrai nom.
- **Court-circuit** : corpus à deux colonnes, refus en canal, entrée dans le miroir, rapport
  avec une lecture en échec.
- **Journal** : écrit sur une lecture d'autrui, absent sur une lecture de soi ou à zéro
  message, aucun champ de contenu.
- **Avis** : présent dans le DM d'arrivée, durée lue sur la source unique.

## Hors périmètre

- Les noms de personnes **inconnues** de l'annuaire (pas de détection d'entités).
- Le contenu des documents PDF/DOCX produits : ils ne partent pas chez un modèle.
- Les journaux Vercel (déjà couverts par `maskPii`).
- Le dépôt du dossier auprès de l'APDP, et l'avis d'un juriste.

## Documentation

Une nouvelle page `docs/conception/conformite.md` (le pourquoi de chaque décision ci-dessus),
une entrée `CHANGELOG.md`, et une ligne dans `CLAUDE.md` (variables d'environnement, court-
circuits : **treize** désormais). Même commit que le code concerné, selon la règle du dépôt.
