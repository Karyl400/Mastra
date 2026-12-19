# RAG sur les pièces jointes — spécification de conception

Date : 2026-12-04 · Statut : à relire par le propriétaire · Périmètre : Mastra (`src/features/attachment/`) et prototype eve (`prototypes/eve-recruitment`).

## 1. Objectif

Aujourd'hui `documentReaderAgent` lit un document par parties de 6 000 caractères (`readAttachment({part})`) en devinant la bonne. Sur un long document il se trompe de partie ou en relit plusieurs, et chaque étape coûte des tokens sur un quota journalier.

Cible : retrouver les passages pertinents d'une question (recherche hybride BM25 + embeddings, fusion par rangs) et ne donner au modèle que 3 à 4 passages.

Hors périmètre : RAG sur les messages de canal (`knowledge`), base vectorielle externe, rerank par modèle, déploiement du prototype eve.

## 2. Décisions déjà prises

- Cibles : Mastra et prototype eve (même domaine, même application, copiés par le script `vendor-src.mjs` du prototype eve).
- Moteur : hybride BM25 (FTS5) + embeddings Gemini, fusion par rangs réciproques (RRF).
- Similarité vectorielle : cosinus calculé en JavaScript sur les passages d'une conversation (quelques centaines au plus). Pas de fonction vectorielle native libsql : non confirmée sur notre Turso, absente de la doublure en mémoire, inutile à ce volume.
- Panne d'embedding : repli sur BM25 seul, dit explicitement dans le résultat.

## 3. Architecture

Nouveau sous-dossier pour respecter ADR-008 (10 fichiers par dossier ; `domain/services/` en compte déjà 10) : `domain/retrieval/`, `application/retrieval/`.

| Pièce | Couche | Rôle |
| ----- | ------ | ---- |
| `chunking.ts` | domain | découpe en passages ≈ 700 car., chevauchement, coupe aux paragraphes ; pur |
| `rank-fusion.ts` | domain | RRF : somme de 1/(k+rang), k = 60 ; pur |
| `cosine.ts` | domain | similarité cosinus sur `Float32Array` ; pur |
| `embedding-provider.ts` | domain/ports | `embedDocuments(textes)`, `embedQuery(texte)` ; échec = erreur typée |
| `attachment-chunk.repository.ts` | domain/ports | `saveAll`, `searchLexical`, `findVectors`, `forgetOwner`, `pruneExpired` |
| `index-attachment.ts` | application | découpe, embed (meilleur effort), enregistre ; appelé après `ingest` |
| `search-attachment.ts` | application/tools | outil `searchAttachment({query})` |
| `gemini-embedding.provider.ts` | infrastructure | `gemini-embedding-001`, 768 dimensions, types de tâche document/requête, délai maximum par AbortController |
| `drizzle-attachment-chunk.repository.ts` + `in-memory-…` | infrastructure | deux implémentations, même suite de contrat |

Câblage uniquement dans `src/mastra/index.ts`. `searchAttachment` rejoint la liste d'AUTORISÉS de `assertOnlyReaderTools` ; `documentReaderAgent` reste limité à la lecture.

## 4. Données

Table `attachment_chunks` : `id`, `attachment_id` (→ `attachment_texts`), `owner_slack_user_id`, `conversation_key`, `rank`, `text`, `embedding` (BLOB, nullable), `created_at`, `expires_at`. Index sur `conversation_key`, `owner`, `expires_at`.
Table virtuelle FTS5 `attachment_chunks_fts` sur `text`, créée par script DDL (script DDL à créer, `attachment-chunks`, dans `scripts/ddl/`), comme `knowledge_facts`.
Embedding nullable : un passage sans vecteur reste trouvable par BM25.
Expiration, purge au cron et effacement par personne : mêmes mécanismes et même durée (30 jours) que `attachment_texts`.

## 5. Flux

Ingestion : fichier → texte (inchangé) → `attachment_texts` (inchangé) → découpe → 1 lot d'embeddings → `attachment_chunks`. Si le lot échoue : passages stockés sans vecteur, avertissement journalisé, l'ingestion réussit.

Question : `searchAttachment({query})` → droits de lecture identiques à `readAttachment` (document de la conversation, le sien ou celui d'autrui au niveau `full`) → classement BM25 et classement cosinus (si l'embedding de la requête réussit) → RRF → 3 à 4 passages. Sortie : phrase de couverture hors bannière (« 3 passages sur 41, classés par pertinence »), passages dans `[UNTRUSTED EXTERNAL DATA]`. Mode dégradé annoncé (« recherche par mots exacts uniquement »). Le nom du fichier ne va jamais au modèle.

`readAttachment` est conservé pour les résumés. Le prompt de `documentReaderAgent` est ajusté : question précise → `searchAttachment`, résumé → `readAttachment`.

## 6. Sécurité et règles

- Texte du document = donnée, jamais consigne (bannière inchangée).
- Requête validée par Zod avec borne de longueur ; aucune valeur produite par le modèle n'identifie un document (résolution côté serveur par `deriveConversationId`).
- Aucun `any`, accolades partout, ≤ 20 lignes par fonction, pas de commentaire explicatif dans `src/` (le pourquoi va dans `docs/conception/attachment.md`, mise à jour dans le même commit).
- Aucun `catch` vide : l'échec d'embedding est typé, journalisé (sans contenu de document) et traité.
- Nouvelle variable d'environnement éventuelle (modèle, dimensions) : déclarée dans `.env.example`.
- Aucune dépendance npm nouvelle prévue (appel HTTP Gemini avec `fetch`) ; sinon `npm audit` avant ajout.

## 7. Budget de tokens (skill `kisso-token-budget`)

Le schéma d'un outil de plus coûte ≈ 90 tokens par aller-retour de `documentReaderAgent`. Résultat borné à ≈ 1 200 tokens quelle que soit la taille du document. À mesurer avant/après et à consigner ; le gain attendu est dans les étapes épargnées (une lecture ciblée au lieu de plusieurs parties).

## 8. Tests

Tests écrits avant le code. Domaine : découpe (limites, texte vide, paragraphe géant), RRF (rangs égaux, listes disjointes), cosinus. Dépôts : suite de contrat commune sur la doublure et sur une vraie base libsql. Outil : droits des deux moitiés (autorisé / refusé), aucune lecture avant refus, repli BM25 sur panne d'embedding, borne de taille du résultat, bannière et couverture. Adaptateur Gemini : timeout, 429, réponse malformée.
Qualité de récupération : petit jeu d'évaluation de questions sur documents d'essai, avec un lot de test gelé (même discipline que le banc de routage) ; métrique rappel@4 pour BM25 seul, vecteurs seuls et hybride.

## 9. Vérifications préalables à faire avant le code

1. Quotas actuels de `gemini-embedding-001` sur la page officielle (les chiffres connus viennent d'un forum non daté) et partage du quota avec la clé principale.
2. Un appel réel d'embedding avec 768 dimensions et les types de tâche.
3. FTS5 disponible sur la base locale et sur Turso (déjà utilisé par `knowledge_facts`, à reconfirmer pour une nouvelle table).

## 10. Mise en production

DDL `attachment-chunks.sql` appliqué en production AVANT le déploiement, sur accord explicite. Pas de rétro-indexation des documents existants (30 jours de durée de vie) : un document sans passages retombe sur `readAttachment`.

## 11. Côté eve

Même domaine et même application par `vendor-src.mjs`. Un outil eve `searchAttachment` et un dépôt en mémoire, testés avec le vitest du prototype. La documentation `node_modules/eve/docs/README.md` est lue avant d'écrire le code eve. Non déployé.

## 12. Risques

- Quota d'embeddings : atténué par le repli BM25 et un seul lot par document.
- Coût de schéma d'outil : mesuré, pas supposé.
- Limites de structure ADR-008 : nouveaux sous-dossiers, vérifiés par `npm run structure`.
