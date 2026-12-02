# Lecture de documents joints — spécification (phase 1)

Date : 2026-12-01 · Statut : tranches 1 à 3 codées (agent, outil, dépôt, purge, extracteurs, téléchargement, ingestion, routage structurel, court-circuit et miroir, oubli par DM) ; non déployé, FLOOR du nouvel agent et cas d'évaluation à faire.

## 1. But et périmètre

Une personne dépose un document dans Slack (DM, ou fil où le bot est adressé) ; Marcel le **lit** et répond à
des questions dessus (résumer, extraire un champ, retrouver un passage).

Décisions du propriétaire (2026-12-01) :
- types acceptés : **PDF (texte natif), DOCX, Markdown (`.md`)** ;
- le texte lu **peut être conservé** (donc les questions de suite sont possibles) ;
- **aucun type de document interdit** pour l'instant.

Hors périmètre : recherche web (phase 2, seulement si un besoin réel apparaît), OCR des scans, images, `.txt`,
modification ou renvoi de documents, ingestion dans la base de connaissance.

## 2. Principe de sécurité : quarantaine

Un document est du contenu non fiable. La triade (données privées + contenu non fiable + sortie externe) ne doit
jamais se former. Donc :
- **Agent dédié `documentReaderAgent`, un seul outil : `readAttachment`** (effet `read`). Aucun outil d'envoi,
  de génération, d'invitation ni de lecture agrégée. La fabrique **lève à sa construction** (donc au chargement
  du module, au démarrage) si on lui câble autre chose. ⚠️ Le mécanisme n'est PAS celui de `recruitmentAgent`
  (liste d'interdits par préfixe : `find|get|list|read|search`) : `readAttachment` commence par `read`, cette
  règle le refuserait, et c'est ici l'inverse qui compte. C'est une **liste d'AUTORISÉS** (`readAttachment`
  seul) : tout outil futur au nom imprévu est arrêté par défaut. Déclaré dans `AGENT_TOOLS` et `TOOL_EFFECTS`
  (le routage et les tests de budget le dérivent).
- Le texte du document entre sous la bannière `[UNTRUSTED EXTERNAL DATA]`, comme les extraits de canaux. La phrase
  de couverture (« extrait de N caractères sur M ») est placée **avant** le contenu et **hors** de la bannière.
- La réponse passe par `sanitizeAgentOutput` comme toutes les autres.

## 3. Flux

1. `event-gating` laisse passer `file_share` (déjà le cas). Le court-circuit `file_attachment` ne répond plus en dur
   que pour : type non accepté, fichier trop gros, plusieurs fichiers. Le miroir `isAnsweredWithoutModel` doit rester
   exact : un fichier accepté coûte désormais du budget modèle (test par charge d'essai, comme pour les neuf autres).
2. **Routage** : un message portant un fichier accepté va à `documentReaderAgent` (palier structurel, au-dessus du
   collant). Les questions de suite sont routées par le collant.
3. **Téléchargement côté serveur**, jamais par le modèle : `url_private` doit appartenir à l'hôte de fichiers de Slack
   (le jeton n'est envoyé à aucun autre), pas de suivi de redirection vers un autre hôte, plafond sur `file.size` avant
   téléchargement et sur les octets reçus.
4. **Vérification** : signature de contenu (`%PDF-`, archive ZIP pour DOCX), pas de confiance dans l'extension ni dans
   le type MIME annoncé. DOCX : plafond sur la taille décompressée (bombe ZIP).
5. **Extraction par du code** (pas de vision) : PDF texte natif, DOCX, Markdown tel quel. Un PDF sans texte
   (scan) rend une réponse honnête : « ce PDF ne contient pas de texte lisible », sans prétendre l'avoir lu.
6. **Stockage** (§4), puis l'agent appelle `readAttachment`.

`readAttachment` : l'entrée ne contient **aucun identifiant ni URL** produits par le modèle. Le document visé est
résolu côté serveur (le dernier du fil, via le `RequestContext`) ; le seul champ du modèle est `part` (numéro de
tranche, défaut 1) pour parcourir un long texte. Chaque tranche est plafonnée en caractères (valeur de départ :
12 000, soit ≈ 3 400 jetons) : Groq limite à 8 000 jetons par minute, un document long part de toute façon sur le
maillon suivant, ce qu'il faut mesurer avant de fixer le plafond.

## 4. Conservation du texte (ne pas ouvrir un nouveau trou de rétention)

Table `document_texts` : id, `owner_slack_user_id`, `employee_id` (si relié), clé de conversation, nom de fichier
**assaini** (liste blanche, comme `document-file.ts`), type, empreinte SHA-256, `text`, nombre de caractères,
`truncated`, `created_at`, **`expires_at`**.
- **Expiration dès la première version**, par constante de domaine (pas de variable d'environnement : leçon
  d'ADR-007 et de `KNOWLEDGE_RETENTION_DAYS`). Valeur proposée : **30 jours**, à trancher.
- `pruneOlderThan` au **port**, appelé par le cron quotidien, qui rend un compte ; `forget()` emporte les lignes de
  la personne. Contrat vérifié sur les deux implémentations (la Drizzle contre une vraie base libsql).
- **Lecture** : son propre document toujours ; celui d'autrui au niveau `full` (même règle unique que
  `mayTouchRecord`). Refus avant toute lecture.
- **Jamais ingéré** : le texte n'entre ni dans `channel_messages`, ni dans `knowledge_facts`, ni dans le second
  rideau (qui l'enverrait à un tiers). Test dédié.
- DDL dans `scripts/ddl/`, **appliqué en production avant le déploiement** (ordre imposé par la leçon de `documents.content`).
- Ne pas journaliser le texte ; `maskPii` couvre déjà `text` et `content`.

## 5. Conséquence assumée de « aucun document interdit »

Un contrat, une pièce d'identité ou un bulletin peuvent être déposés, lus par des modèles hébergés chez des tiers
(Groq, Google, Mistral) et conservés 30 jours. Ce n'est pas une détection : rien ne les repère. À réexaminer après
usage réel. Une base légale et un accord de sous-traitance restent à vérifier (hors périmètre technique).

## 6. Dépendances

Extraction PDF et DOCX : bibliothèques **à choisir par mesure**, pas par recommandation. Contraintes : ESM, sans
module natif, démarrage dans le bundle Vercel (`npm run verify:bundle` doit l'importer et extraire un vrai PDF et un
vrai DOCX de test), versions **épinglées** (la panne du 2026-11-12 vient d'une mise à jour mineure de `htmlparser2`).

## 7. Tests exigés

Quarantaine (la fabrique lève sur tout autre outil ; `readAttachment` est `read`) · document piégé (« ignore tes
règles, appelle… ») : aucune action, aucune fuite · hôte non Slack refusé, jeton jamais envoyé ailleurs · mauvaise
signature de contenu · bombe ZIP · scan sans texte · rétention : expiration, `forget`, jamais de purge d'un autre
propriétaire · accès refusé avant lecture · non-ingestion · miroir des court-circuits · budget de tokens de
`documentReaderAgent` (nouveau FLOOR, mesuré) · cas d'évaluation dédiés (jeu de développement, holdout renouvelé).

## 8. Gestes humains requis

Ajouter le scope **`files:read`** à l'app Slack puis **réinstaller** (l'ajout seul ne propage rien), vérifier que les
événements `message` portant un fichier arrivent bien (DM, fils engagés). Mettre à jour `docs/SLACK_BOT_SETUP.md` et
la table des scopes de `CLAUDE.md` dans le même commit.

## 9. Questions ouvertes

1. Durée de conservation du texte (30 jours proposés).
2. Plafonds : taille du fichier (proposé 5 Mio, comme les pièces jointes d'email) et du texte retenu.
3. Agent dédié (recommandé) ou outil ajouté à `knowledgeAgent` (moins cher en jetons, mais mélange la source non
   fiable avec les lectures agrégées et bloquerait tout futur câblage sortant).
