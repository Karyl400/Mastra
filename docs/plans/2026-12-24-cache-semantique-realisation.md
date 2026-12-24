# Cache sémantique : plan de réalisation

Suite du §3 de `2026-12-24-proactivite-cache-web-rag.md`. Ce fichier ne reprend pas le raisonnement, seulement ce qui se construit, dans quel ordre, et ce qui reste éteint.

## Ce qui est livré dans ce lot

Du code, éteint par défaut (`SEMANTIC_CACHE` absent = rien ne change). Rien n'est appliqué en production : la table demande un accord explicite, le déploiement aussi.

## Nouvelle feature `semantic-cache`

- `domain/ports` : `SemanticCacheRepository` (enregistrer, lire par portée, compter un usage, purger), `QuestionEmbedder`.
- `domain/services` :
  - `cache-mode` : `off` (défaut), `shadow`, `on` ; constantes seuil 0,92, marge 0,02, durée 24 h.
  - `question-normalizer` : minuscules, sans accents ni ponctuation.
  - `cache-admission` : liste fermée des raisons de refus (outil appelé, fil déjà engagé, adresse, mention, chiffre ou date, mot du temps, nom du demandeur dans la réponse, réponse trop longue ou vide, texte censuré).
  - `cache-scope` : agent + niveau d'accès + génération (empreinte du déploiement).
  - `match-verification` : mêmes nombres, mêmes noms propres, mêmes négations.
  - `match-decision` : seuil, marge sur le deuxième meilleur, vérification ; rend la raison d'un refus.
- `application/services` : `lookupCachedAnswer` (exact puis vectoriel) et `rememberAnswer` (admission, vecteur, écriture).
- `infrastructure/repositories` : Drizzle et doublure en mémoire, même suite de contrat sur les deux.
- Table `semantic_cache` (DDL `scripts/ddl/semantic-cache.sql`, **non appliqué**).

## Branchement

- Dans `agent-pipeline.ts`, juste avant l'appel du modèle : recherche. Juste après la réponse assainie : écriture. Dépendance **facultative** du handler (`semanticCache`), jamais construite par défaut : un test qui ne l'injecte pas n'a rien à neutraliser.
- `shadow` : le cache calcule ce qu'il aurait servi, journalise (`SEMANTIC_CACHE` dans l'audit : issue, similarité, raison de refus, recouvrement entre la réponse en cache et la vraie), ne sert **rien**. Aucun texte de question n'entre dans le journal.
- `on` : sert la réponse en cache, avec le même assainissement de sortie et la même mémoire de fil que si le modèle avait répondu.
- Purge des lignes expirées au cron quotidien, avec celle des documents.

## Ce que je ne fais pas

- Pas d'activation : `shadow` pendant 7 jours est une décision de déploiement, pas de code.
- Pas de cache pour un tour qui a appelé un outil, ni pour un fil qui a déjà un historique.
- Pas de modèle d'embedding chargé tant que `SEMANTIC_CACHE` est éteint.

## Avant d'allumer `shadow` en production

1. Appliquer `scripts/ddl/semantic-cache.sql` (accord explicite).
2. Poser `SEMANTIC_CACHE=shadow` et `DOCUMENT_EMBEDDINGS=on` n'est **pas** requis : le cache charge son propre extracteur local (même modèle e5, jamais lancé pour de vrai à ce jour).
3. Lire le journal sur 7 jours, compter les faux positifs, puis décider `on`.
