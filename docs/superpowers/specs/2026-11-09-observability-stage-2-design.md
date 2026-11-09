# Observabilité, étape 2 — tous les plans, filtrables

**Date :** 2026-11-09 · **Suite de :** `docs/superpowers/specs/2026-11-06-observability-design.md`
(étape 1 livrée, commit `9114a19`, déploiement `jya093b5c`). **Sources :**
`research_notes/Ameliorations tous plans/observabilite_evals.md`, `performance_cout.md`,
`architecture_agents.md`, synthèse `reports/Ameliorations tous plans.md` (non versionnés).

## 1. But

Passer de 16 signaux à environ 50, répartis en dix onglets (une vue d’ensemble et neuf plans), et pouvoir isoler un agent, un
maillon ou une surface (DM ou canal). Les nouvelles mesures portent sur ce qui est aujourd'hui
invisible : le palier de routage, les échecs de maillon avant repli, la durée de chaque outil, le
cache de prompt, les messages servis sans modèle, et des contrôles de qualité à zéro token.

**Aucun appel de modèle ajouté. Aucun DDL** : tout passe par `audit_logs`.

**Hors périmètre** (étape 3) : 👍/👎 par réaction, résultats de `npm run eval`, annotation des
traces (exige une décision du propriétaire sur la lecture du contenu), alertes poussées.

## 2. Décisions prises avec le propriétaire

| Question | Décision |
|---|---|
| Périmètre | Données existantes **et** nouvelles écritures, sans évaluation |
| Organisation | Onglets + filtres globaux (fenêtre, agent, maillon, surface) |
| Où se calcule un filtre | **Côté serveur**, en rejouant le même catalogue : le jugement n'est écrit qu'une fois |
| Trace d'outil | **Enveloppe maison** dans `AGENT_RUN`, noms de champ empruntés à OTel GenAI, pas `@mastra/observability` |

## 3. Écritures

Principe : **on écrit des faits bruts, on dérive les verdicts à la lecture.** Un contrôle
calculé à l'écriture serait figé dans les anciennes lignes ; calculé à la lecture, il se rejoue
sur 14 jours dès qu'on corrige sa règle.

### 3.1 Contexte de tour

`src/shared/observability/turn-recorder.ts` (nouveau : n'existe pas encore) expose un
`AsyncLocalStorage` ouvert par le handler autour de `agent.generate()`, avec `recordFailedLink`,
`recordToolSpan` et `snapshotTurn`. Hors tour (cron, second rideau, scripts, tests), les
enregistreurs **ne font rien**. Deux tours concurrents ne partagent rien.

### 3.2 Champs ajoutés à `AGENT_RUN.details`

| Champ | Source | Forme |
|---|---|---|
| `route` | `explainRoute(text, sticky)` dans `src/features/notification/domain/services/agent-routing.ts`, dont `routeToAgent` devient `explainRoute(...).agentId` | `{ tier, requiredTool \| null }`, avec `tier` ∈ `reminder \| escape \| channel_invite \| structural \| sticky \| sticky_overridden \| topic \| default` |
| `threadKey` | SHA-256 de la clé de conversation, tronqué à 10 caractères hex | relie les tours d'un fil sans l'identifier |
| `failedLinks` | `withChainFailureLogging` (`src/shared/llm/model-fallback.ts`) pousse dans le contexte du tour | `[{ link, status, kind }]`, avec `kind` ∈ `quota \| schema \| timeout \| other` ; **jamais** le message d'erreur, qui peut citer le prompt |
| `cachedInputTokens` | `response.usage.cachedInputTokens` | nombre, ou `null` si le fournisseur ne le rend pas |
| `toolSpans` | `withToolTiming(tool)`, posé une fois sur tous les outils dans `src/mastra/index.ts` | `[{ tool, durationMs, outcome }]`, avec `outcome` ∈ `ok \| threw \| denied` ; ni arguments ni résultat |
| `ungrounded` | `countUngroundedEntities(responseText, toolResultsText)`, fonction pure | `{ checked, missing }` |

`countUngroundedEntities` v1 extrait de la réponse les emails, les dates (françaises et ISO), les
nombres d'au moins deux chiffres et les jetons de canal `<#C…>`, puis compte ceux qui n'apparaissent
dans aucun résultat d'outil du tour. **Pas de noms propres en v1** : trop bruité sans le
dictionnaire du sous-projet A. Un tour sans outil n'est pas contrôlé (`checked: 0`).

`withToolTiming` relance l'erreur d'origine telle quelle. `denied` est reconnu sur la forme de
refus d'autorisation que les outils rendent déjà.

### 3.3 Nouvelle action `SHORT_CIRCUIT`

`AUDIT_ACTIONS.shortCircuit = 'SHORT_CIRCUIT'`. `resourceId` = le type de court-circuit,
`details` = `{ isDm, durationMs }`, `actor_id` = l'utilisateur Slack, comme pour les autres
actions. Elle est écrite en tâche de fond, au point où chaque court-circuit poste sa réponse,
donc **hors du chemin d'acquittement**. Un échec d'écriture perd la trace, jamais la réponse.

### 3.4 Ce qui n'est jamais écrit

Le mot-clé reconnu par le routage (c'est un fragment du texte), un message d'erreur de
fournisseur, les arguments ou résultats d'outil, le texte de la réponse.

## 4. Dérivations à la lecture

Fonctions pures dans `src/features/observability/domain/services/` :

- **Contrôles de trajectoire** : outil exigé par la bande non appelé ; plus de 4 appels d'outils
  dans un tour ; au moins un outil en `threw`.
- **Mauvais aiguillage probable** : l'outil exigé n'est pas câblé sur l'agent servi
  (`agentHasTool`), **ou** le tour suivant du même `threadKey`, moins de 10 minutes plus tard,
  est servi par un autre agent.
- **Reformulation** (signal de tri, affiché comme tel) : deux tours du même `threadKey` à moins
  de 120 s d'intervalle, le second sans outil agissant.
- **Tokens économisés par les court-circuits** : nombre de court-circuits × médiane des tokens
  d'entrée des tours de `onboardingOrchestrator` sur la fenêtre. C'est un **équivalent**,
  annoncé comme tel.
- **Coût équivalent** au tarif payant public de chaque maillon, constante datée dans le
  catalogue. Ce n'est pas une facture.
- Les lignes antérieures à l'étape 2 sont classées `not_measured` pour ces signaux, **jamais 0**.

## 5. Catalogue — dix onglets

Chaque signal reste une fiche (question, propriétaire, fenêtre, échantillon minimal, seuil
**justifié**, action, source) et gagne `tab` et `filterableBy: ('agent' | 'link' | 'surface')[]`.
Les 16 signaux de l'étape 1 sont conservés et rangés dans les onglets. ★ = dépend des nouvelles
écritures.

1. **Vue d'ensemble** — quatre objectifs de service avec budget d'erreur : *répond* (tours sans
   échec), *vite* (p95 bout-en-bout), *ne ment pas* (démentis + entités non ancrées), *bon agent*
   (mauvais aiguillage). Puis les seuls signaux en warn ou critical.
2. **Latence** — p50/p95/p99, décomposition, histogramme ; latence par agent ; par maillon ;
   ★ part du temps passée dans les outils.
3. **Tokens et quota** — tokens d'entrée et de sortie par tour (p50/p95) ; tokens par jour
   comparés au quota journalier connu de Groq (jauge) ; étapes par tour ; coût équivalent ;
   ★ part de tokens servis depuis le cache ; ★ tokens économisés par les court-circuits.
4. **Qualité** (proxies, jamais une note) — fausses annonces démenties ; promesses de livraison
   démenties ; réponses tronquées ; marqueurs rédigés ; ★ contrôles de trajectoire ; ★ entités
   non ancrées ; ★ reformulations.
5. **Outils** ★ — appels, p50/p95, taux d'échec et de refus par outil ; outils agissants contre
   lecture ; outils par tour ; outils câblés jamais appelés sur 14 jours.
6. **Routage** ★ — répartition par palier ; taux de défaut ; taux de délogement ; mauvais
   aiguillage probable ; matrice palier × agent ; répartition par agent, surface, manager ou non.
7. **Fiabilité des modèles** — mix des maillons servis, santé, `served_by_unknown`, saturation
   (existants) ; ★ échecs par maillon et par cause ; ★ replis par tour ; ★ alerte dédiée « Groq
   rejette en 400 » (piège `OpenAISchemaCompatLayer`).
8. **Sécurité et accès** — refus de sécurité, `AUTHZ_DENIED`, `RATE_LIMITED` (rafale, quotidien),
   risque résiduel.
9. **Sans modèle** ★ — part des messages servis par un court-circuit, répartition par type ;
   **la détresse n'est affichée qu'agrégée sur la fenêtre, et « moins de 3 » remplace le nombre
   exact** : à 7 personnes, « 1 cette semaine » désigne quelqu'un.
10. **Plateforme et dérive** — fraîcheur Slack et cron, commit, retries et doublons, prises
    reprises, rappels (existants) ; dérive semaine courante contre précédente sur la répartition
    par agent (Jensen-Shannon), les latences (Kolmogorov-Smirnov) et les tokens par tour, avec
    taille d'effet, échantillon minimal et persistance sur 2 fenêtres.

Les seuils restent **provisoires** et seront recalibrés après deux semaines de traces enrichies.

## 6. Route filtrée

`GET /observability/signals?window=&agent=&link=&surface=`

| Paramètre | Valeurs | Défaut |
|---|---|---|
| `window` | `24h`, `7d`, `14d` | `7d` |
| `agent` | `all` ou un identifiant de `KNOWN_AGENT_IDS` (liste dérivée) | `all` |
| `link` | `all`, `groq`, `gemini`, `mistral`, `unknown` | `all` |
| `surface` | `all`, `dm`, `channel` | `all` |

- Valeur hors liste → **400** `invalid_filter`. Pas de repli silencieux sur `all`.
- Authentification inchangée : 503 sans `DASHBOARD_TOKEN`, 401 sur mauvais jeton,
  `Cache-Control: no-store`.
- Les faits sont lus **une fois sur 14 jours** (fenêtre maximale et base de la dérive) et gardés
  **30 s par instance**. `filterFacts(facts, filters)` filtre en mémoire, puis le catalogue est
  rejoué. Un échantillon réduit passe de lui-même en `insufficient_sample`.
- Une fiche dont un filtre actif ne s'applique pas est calculée sur l'ensemble et marquée « non
  filtré par … ».
- Instantané enrichi : `filters` (écho), `available` (agents et maillons présents),
  `facts: { read, truncated, unreadableDetails, notMeasured }`, et pour chaque signal `tab`,
  `series` (par jour), `distribution` (tranches) ou `breakdown` (parts) selon le cas.
- La troncature au-delà de 3 000 lignes cesse d'être silencieuse (`facts.truncated`).

## 7. Page

| Fichier | Rôle |
|---|---|
| `src/api/observability-page.ts` | coquille : en-tête, filtres, onglets, contenu — **aucun chiffre** |
| `src/api/observability-page.script.ts` | jeton, chargement, rafraîchissement 60 s, état dans l'URL |
| `src/api/observability-tabs.script.ts` (nouveau : n'existe pas encore) | rendu d'un onglet, cartes et fiches |
| `src/api/observability-charts.script.ts` (nouveau : n'existe pas encore) | SVG à la main : histogramme, barres empilées, série par jour, barres de répartition, jauge |
| `src/api/observability-page.styles.ts` | styles, mode sombre |

- Onglet et filtres dans le fragment d'URL (`#tokens?window=24h&agent=…`), jamais le jeton, qui
  reste en `sessionStorage` et part en `Authorization: Bearer`.
- Chaque onglet affiche le nombre de ses signaux en warn ou critical.
- Sur un échec de chargement, l'écran précédent reste affiché sous une bannière « données du
  HH:MM ».
- Vue d'ensemble vide d'alertes : « Rien à signaler sur N exécutions », jamais une page blanche.
- Carte : état en toutes lettres et en couleur (jamais la couleur seule), valeur, `n`,
  mini-graphique ; `insufficient_sample` gris, jamais vert ; un clic ouvre la fiche.
- Toute valeur insérée dans le DOM passe par `esc()`.

## 8. Vie privée

- Aucun texte, nom, adresse ni identifiant Slack de personne dans l'instantané. Le test des clés
  de contenu (`text`, `content`, `body`, `email`, `user`, `prompt`) couvre le nouvel instantané.
- `threadKey` est un hachage tronqué, utilisé seulement pour relier des tours entre eux.
- Seuil « moins de 3 » sur la détresse.

## 9. Erreurs

- Une lecture en échec ne tue que ses propres signaux.
- Une écriture d'audit en échec perd la trace, jamais la réponse.
- `details` illisible : la ligne est gardée avec des métriques nulles et comptée dans
  `unreadableDetails` (règle de l'étape 1).

## 10. Tests

- `explainRoute` : **tous les tests de routage existants passent sans modification** ; un cas
  par palier ; `routeToAgent ≡ explainRoute().agentId` sur le corpus existant.
- Contexte de tour : inerte hors tour ; deux tours entrelacés ne mélangent rien.
- `failedLinks` : 429 puis maillon servi → une entrée `quota` ; 400 → `schema` ; aucun message
  d'erreur stocké.
- `withToolTiming` : `ok`, `threw` (erreur relancée identique), `denied` ; ni arguments ni
  résultat ; **tous** les outils du registre sont enveloppés.
- `countUngroundedEntities` : corpus à deux colonnes (présentes / absentes), dates françaises et
  ISO, emails, nombres, jetons de canal.
- `SHORT_CIRCUIT` : chaque entrée du miroir `isAnsweredWithoutModel` écrit sa trace, avec une
  charge d'essai par type ; un oubli rougit.
- Dérivations : trajectoire, mauvais aiguillage, reformulation, tokens économisés ; lignes
  anciennes → `not_measured`.
- Catalogue : fiche complète, onglet, `filterableBy`, seuil justifié pour chaque signal.
- Route : 400 par filtre invalide, écho, `available`, cache 30 s, 503/401/200.
- Lecteur : vraie base libsql en mémoire, lignes anciennes et nouvelles, `SHORT_CIRCUIT`.
- Gardes existantes : fonctions ≤ 100 lignes, fichiers ≤ 200 lignes, aucun commentaire dans
  `src/`, `architecture.test.ts`, ancres de `docs/conception/observability.md`,
  `claimed-invariants`.

## 11. Livraison et vérification

1. `typecheck`, `lint`, `test:unit` verts.
2. Aucun DDL.
3. `npx vercel --prod --yes`, puis sonde : `/observability` 200 sans chiffre ;
   `/observability/signals?agent=xxx` → 400 ; avec jeton → 200 et environ 50 signaux.
4. `scripts/probe-message.mts` (un appel de quota) : la trace porte `route`, `toolSpans`,
   `cachedInputTokens` et `failedLinks`. Un « bonjour » produit une ligne `SHORT_CIRCUIT`.
5. Même commit que le code concerné : `docs/conception/observability.md`, `CHANGELOG.md`,
   bannière de `CLAUDE.md`.

## 12. Ouvert

- Le quota journalier de Groq affiché dans la jauge est une constante datée : à relever dans les
  en-têtes `x-ratelimit-*` avant de s'y fier.
- Tarifs du coût équivalent : constantes datées, à revoir si un maillon passe en payant.
- Sémantique exacte de `cachedInputTokens` chez Groq (« subtracted from your limits after
  processing ») : à vérifier sur les premières traces avant d'en tirer une conclusion sur le TPM.
