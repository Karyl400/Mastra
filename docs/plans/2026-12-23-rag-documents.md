# Plan : recherche sémantique dans les documents déposés (PDF, DOCX, Markdown)

Écrit le 2026-12-23, mis à jour le même jour avec tes trois décisions. Statut : **plan à valider, rien n'est implémenté**.

Décisions du propriétaire, déjà prises :

1. Un modèle d'embedding **dédié** aux fichiers déposés, distinct de celui du routage des agents.
2. Embedding **local** (modèle exécuté dans le processus, aucune donnée ne sort). Revient sur ton choix précédent de l'API.
3. **Plusieurs documents** d'une même conversation peuvent être interrogés si besoin.
4. Limite de structure à 150 lignes par fichier (ADR-012) : le découpage en fichiers ci-dessous la respecte.

## 1. Ce qui existe

- Le fichier est téléchargé, converti en texte (60 000 caractères au plus), stocké 30 jours dans `attachment_texts`.
- `readAttachment` rend le **dernier** document de la conversation, par tranches de 6 000 caractères (paramètre `part`, 1 à 20).
- Aucune recherche : pour répondre à « quelle est l'échéance de la section 4 ? », l'agent lit les tranches une à une. Chaque tranche coûte environ 1 700 jetons et chaque aller-retour est un appel de modèle de plus. Un document de 60 000 caractères coûte jusqu'à 10 allers-retours.
- Le routage des agents a déjà un embedder (`gemini-route-embedder.ts`, `gemini-embedding-001`, 768 dimensions, tâche `SEMANTIC_SIMILARITY`, délai 1,5 s). Il est réglé pour classer de courtes phrases, pas pour retrouver un passage dans un long texte.

## 2. Ce qu'on construit

Au dépôt du fichier, le texte est découpé en passages, chaque passage reçoit un vecteur. À la question, on vectorise la question et on ne rend à l'agent que les passages les plus proches, au lieu de toutes les tranches.

### Modèle d'embedding dédié, local

- Port `DocumentEmbedder` dans le domaine ; adaptateur `src/features/attachment/infrastructure/providers/local-document-embedder.ts`. Aucun code, aucune variable, aucun quota partagés avec le routage (qui reste sur Gemini).
- Modèle : `Xenova/multilingual-e5-small` (multilingue, bon en français, déjà mesuré dans `prototypes/eve-recruitment/bench/routing/`), quantifié `q8`, **384 dimensions**, vecteurs normalisés. Il s'exécute dans le processus Node avec `@huggingface/transformers` (nouvelle dépendance du dépôt principal, aujourd'hui seulement dans le prototype).
- Préfixes propres à E5 : `passage: ` devant chaque passage, `query: ` devant la question. Ce sont l'équivalent local des types de tâche asymétriques.
- Interrupteur propre : `DOCUMENT_EMBEDDINGS=on`, éteint par défaut. Chargement paresseux : le modèle n'est chargé qu'au premier document ou à la première question, jamais au démarrage.
- **Aucune donnée ne sort** pour cette étape : le contenu des documents ne part pas chez un tiers. Pas de quota, pas de clé, pas de panne réseau.
- Coût : environ 120 Mo de modèle (téléchargés une fois depuis Hugging Face, puis mis en cache sur disque) et 200 à 400 Mo de mémoire une fois chargé ; ingestion de 80 passages en quelques secondes sur CPU, dans le traitement de fond.

### À régler pour l'hébergement (Dokploy, `Dockerfile`)

- Le `Dockerfile` installe avec `--ignore-scripts` : la bibliothèque native `onnxruntime-node` doit être vérifiée dans l'image finale (binaires présents, pas de téléchargement bloqué). Test à faire dans l'étape 2, en construisant l'image.
- Le modèle doit être **mis en cache dans l'image** (téléchargement à la construction, dossier fixé par variable), sinon le premier document après chaque déploiement attendrait un téléchargement.
- Le mode Vercel n'est plus l'hébergement actuel (ADR-011) : il n'est pas visé, la dépendance native y poserait des problèmes de taille.
- Mesurer la mémoire du conteneur Dokploy avant d'activer.

### Découpage

- Passages d'environ 1 000 caractères avec 150 de recouvrement, coupés de préférence sur un titre, un paragraphe ou un saut de ligne (même logique que `cutPoint` de `text-parts.ts`).
- Au plus 80 passages par document.

### Stockage

- Nouvelle table `attachment_chunks` : `id`, `attachment_id`, `position`, `text`, `vector` (BLOB de 384 flottants), `expires_at`. DDL dans `scripts/ddl/attachment-chunks.sql`, **appliquée en production avant le déploiement**.
- Pas d'index vectoriel : 80 passages par document, 5 documents au plus, soit 400 vecteurs ; la similarité cosinus se calcule en code, en moins d'une milliseconde.
- Purge : `pruneExpired` et `forgetOwner` emportent aussi les passages (mêmes règles de rétention et d'effacement que le texte). On corrige au passage le trou connu : `forget()` du produit ne couvrait pas `attachment_texts`.

### Plusieurs documents

- Le port gagne `listActive(conversationKey, now, limit)` : les documents non expirés de la conversation, du plus récent au plus ancien, **5 au plus**. `findLatest` reste pour la lecture par tranches.
- Avec `query`, la recherche porte sur les passages de **tous** les documents lisibles de la conversation, et on garde les 4 meilleurs au total.
- Le modèle ne voit **jamais** de nom de fichier (contrat inchangé) : chaque passage est étiqueté « Document 1 », « Document 2 »… (1 = le plus récent). La phrase de couverture dit combien de documents ont été consultés.
- Lecture par tranches : champ optionnel `document` (1 à 5, défaut 1) à côté de `part`.
- Droits, calculés **document par document** : les siens toujours, ceux d'autrui au niveau `full` seulement. Un document non autorisé est écarté de la recherche sans le dire (pas d'oracle d'existence). S'il ne reste rien de lisible : refus `not_allowed` ou `no_document`, comme aujourd'hui.

### Lecture

- `readAttachment` gagne un champ **optionnel** `query` (une phrase) et un champ optionnel `document`. Pas de second outil : un outil de plus est un schéma réémis à chaque aller-retour (coût attendu : environ +40 jetons, à mesurer).
- Avec `query` : 4 passages, triés par document puis par position, sous la bannière `[UNTRUSTED EXTERNAL DATA]`. La phrase de couverture (« 4 passages sur 63, dans 2 documents… ») est placée avant la bannière, comme pour les extraits de canaux.
- Sans `query`, ou si les vecteurs sont absents, ou si l'embedding échoue ou dépasse 8 s : comportement actuel (tranches). L'échec dégrade, il ne casse jamais.

### Sécurité

- Le texte des passages reste une donnée non fiable, jamais une consigne.
- Le nom de fichier ne sort toujours pas vers le modèle.
- La question est vectorisée sur place : rien ne part chez un tiers pour cette étape.

## 3. Découpage en fichiers (limites ADR-012 : 150 lignes, 5 fonctions, 30 lignes par fonction, 15 fichiers par dossier)

- `domain/ports/document-embedder.ts`, `domain/ports/attachment-chunk.repository.ts`
- `domain/services/chunk-for-embedding.ts`, `domain/services/rank-chunks.ts` (cosinus et sélection)
- `infrastructure/providers/local-document-embedder.ts` (multilingual-e5-small), `infrastructure/providers/fake-document-embedder.ts` (doublure déterministe)
- `infrastructure/repositories/drizzle-attachment-chunk.repository.ts` et sa version en mémoire
- `application/services/index-attachment.ts` (découpe + vectorise + enregistre)
- `application/tools/read-attachment.ts` découpé en `read-attachment.ts` (outil) et `search-attachments.ts` (recherche)

Chaque sous-dossier touché reçoit à jour son `code.md` et son `explication.md`, dans le même commit.

## 4. Étapes (chacune testée, une par commit)

1. Port `DocumentEmbedder` + `chunkForEmbedding` + `rankChunks` (domaine, pur) + tests.
2. Embedder local + doublure déterministe + tests ; ajout de la dépendance, vérification de l'image Docker (binaires natifs, modèle en cache).
3. Table, DDL, dépôt Drizzle et dépôt en mémoire, contrat testé sur les deux (dont `listActive`, purge, effacement).
4. Ingestion : vectorisation après l'extraction ; échec = on garde le texte sans vecteurs.
5. `readAttachment` avec `query` et `document`, multi-documents, droits par document, repli sur les tranches, test de budget de jetons.
6. Purge et effacement des passages ; `docs/conception/attachment.md` et les pages `code.md` / `explication.md` dans le même commit.
7. Jeu d'évaluation : 20 questions sur 3 documents (PDF, DOCX, Markdown) dont 5 qui exigent deux documents ; comparaison tranches contre embedding (exactitude, nombre d'étapes, jetons). Mesure de la mémoire et du temps d'ingestion.
8. Déploiement, **chaque geste avec ton accord** : DDL en production, push, déploiement, puis sonde avec un document fictif. Le scope `files:read` et la réinstallation de l'app Slack sont requis pour toute lecture de fichier réel, indépendamment de ce plan.

## 5. Risques

- Qualité en français sur des documents techniques : mesurée à l'étape 7 avant d'activer.
- Un fichier scanné (images) n'a pas de texte : refus `no_text` inchangé, pas d'OCR.
- Latence et mémoire : le modèle pèse dans le conteneur et le premier chargement est lent ; chargement paresseux, délai propre de 30 s à l'ingestion, repli sur les tranches si le modèle ne charge pas.
- Image Docker : `--ignore-scripts` peut priver `onnxruntime-node` de ses binaires ; vérifié à l'étape 2.
- Plusieurs documents : plus de passages candidats, donc plus de bruit possible ; le plafond de 4 passages et de 5 documents borne le coût.

## 6. Ce que ça ne fait pas

- Pas de recherche à travers les documents d'autres conversations ni « tous mes documents » : la portée est la conversation (le fil, ou le DM).
- Pas d'OCR, pas de tableaux structurés, pas de réécriture des passages.

## 7. Ce que j'attends de toi

Valides-tu ce plan tel quel ? Deux points précis, que je prendrai par défaut si tu ne dis rien :

- 5 documents au plus par conversation, 4 passages rendus par question.
- Interrupteur `DOCUMENT_EMBEDDINGS` éteint par défaut, allumé seulement après la mesure de l'étape 7.
