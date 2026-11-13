# Sécurité — constats du 2026-11-11

Chaque constat porte sa preuve, son exposition réelle et son remède. La colonne « État » est tenue à
jour dans le même commit que le correctif.

| # | Constat | Gravité | État |
| --- | --- | --- | --- |
| S1 | 23 vulnérabilités dans les dépendances de production | Haute | **Partiel** : 23 → 17, le reste attend la montée de Mastra |
| S2 | Pas de `Content-Security-Policy` sur `/dashboard` et `/observability` | Moyenne | **Corrigé** le 2026-11-12 |
| S3 | CI sans contrôle de vulnérabilités ni permissions minimales | Moyenne | **Corrigé** le 2026-11-12 |
| S4 | `DASHBOARD_TOKEN` sans longueur minimale | Basse | **Corrigé** le 2026-11-12 |
| S5 | Déclarations de dépendances inexactes | Basse | **Partiel** : `ai`, `@types/*`, `jszip` corrigés |
| S6 | Deux fournisseurs de modèles sur trois peuvent entraîner sur les données | Haute | geste humain |
| S7 | `audit_logs` sans rétention | Moyenne | ouvert |
| S8 | Zod 3 épinglé porte un avis de sécurité sans correctif en 3.x | Moyenne | ouvert |
| S9 | Aucune protection contre l'essai répété d'un jeton | Basse | ouvert |
| S10 | Node local plus ancien que ce qu'exigent les dépendances | Basse | geste humain |

## S1 — 23 vulnérabilités dans les dépendances de production

**Preuve** : `npm audit --omit=dev`, le 2026-11-11 : 1 critique, 12 hautes, 6 modérées, 4 basses.

| Paquet | Gravité | Qui l'apporte | Exposition réelle |
| --- | --- | --- | --- |
| `shell-quote` | Critique | `mastra` (l'outil de build) | Aucune sur le chemin d'une requête : outil de build |
| `compression`, `serve`, `archiver`, `brace-expansion`, `minimatch` | Haute à modérée | `mastra` | Idem |
| `@mastra/core` (via `@modelcontextprotocol/server`) | Haute | direct | Nulle tant qu'aucun serveur MCP n'est exposé — c'est le cas |
| `undici` 7.29 | Haute | transitif | Client HTTP sortant : déni de service par un serveur distant hostile |
| `hono` ≤ 4.13.10 | Modérée | `@mastra/server` | Serveur HTTP du produit |
| `nodemailer` 9.0.4 | Haute | direct | Faible : les pièces jointes sont des octets, jamais un chemin ou une URL fournis par un tiers |
| `sanitize-html` 2.17.5 | Modérée | direct | Contournements XSS du filtre HTML |
| `js-yaml`, `fast-uri` | Haute | `@mastra/core` | Indirecte |
| `zod` < 4.6.6 | Haute | direct, épinglé | Voir S8 |

**Pourquoi `npm audit fix` n'est pas appliqué en bloc** : la simulation (`--dry-run`) change 360
paquets, dont `@mastra/core` 1.59 → 1.82. Vingt-trois versions mineures de Mastra d'un coup, avec des
changements de comportement connus (trois processeurs d'erreur activés par défaut depuis la 1.73, dont
un qui relance les flux en erreur — donc qui touche la chaîne de repli et le quota). Une montée de
framework se fait dans un lot à part, validée par `npm run eval`, jamais en passant.

**Remède appliqué le 2026-11-12** : mise à jour ciblée de `undici` (7.30.2), `hono` (4.13.18),
`nodemailer` (9.1.1), `fast-uri`, `js-yaml` et `source-map-js`, sans toucher à Mastra. Mesuré après
coup : **17 vulnérabilités** (1 critique, 8 hautes, 4 modérées, 4 basses).

⚠️ **`sanitize-html` est resté en 2.17.5, épinglé, et c'est le résultat d'une panne.** Sa version
2.18.1 corrige deux contournements XSS, mais elle tire `htmlparser2` 12, publié uniquement en module
ES. `sanitize-html` le charge par `require()`, ce que le runtime de Vercel refuse
(`ERR_REQUIRE_ESM`) : le déploiement `a7ycddrmh` a répondu 500 sur toutes les routes pendant environ
deux minutes, le 2026-11-12 à 09:08 UTC, avant retour au déploiement précédent. Aucun événement Slack
n'apparaît dans les journaux de cette fenêtre.

La vérification du bundle était verte en local pour deux raisons, toutes deux corrigées dans
`scripts/verify-vercel-bundle.js` :

1. Node 22.12 et suivants acceptent `require()` d'un module ES ; le runtime de Vercel non. Le bundle
   est désormais démarré avec `--no-experimental-require-module`.
2. La sonde n'affichait que le message de l'erreur, alors que son motif cherchait le **code**
   `ERR_REQUIRE_ESM`. Elle affiche maintenant les deux.

Rejoué sur l'arbre fautif, le contrôle échoue ; sur l'arbre corrigé, il passe.

L'exposition des deux avis restants sur `sanitize-html` est nulle ici : le filtre est appelé avec
`allowedTags: []`, il ne laisse passer aucune balise. Le remède de fond est de remplacer cette
dépendance (six paquets pour retirer des balises) — hors de ce lot.

Les neuf paquets encore signalés en gravité haute ou critique sont nommés, chacun avec sa raison,
dans `scripts/security/accepted-advisories.json`. `npm run audit:gate` échoue sur toute vulnérabilité
haute ou critique **nouvelle**, et aussi quand un avis accepté ne s'applique plus : la liste ne peut
que rétrécir.

**Remède restant** : la montée de Mastra (lot dédié), et S5 pour sortir `mastra` de la production.

## S2 — Pas de `Content-Security-Policy` sur les pages à jeton

**Preuve** : `curl -sI https://mastra-71ya.vercel.app/observability` rend `x-frame-options: DENY`,
`x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `strict-transport-security` — et
aucune `content-security-policy`.

**Exposition** : les deux pages gardent le jeton d'accès dans `sessionStorage` et écrivent du HTML par
`innerHTML`. Toute valeur passe par `esc()` (vérifié par la revue du 2026-11-09), mais c'est la seule
barrière. Une régression d'échappement suffirait à voler le jeton.

**Remède appliqué le 2026-11-12** : une politique stricte par empreinte
(`src/shared/security/content-security-policy.ts`). Le SHA-256 du script et du style est calculé à
partir de la page réellement servie, et l'en-tête n'autorise que ces deux blocs (`default-src 'none'`,
`connect-src 'self'`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`).

Vérifié dans Chrome sans interface, sur les deux pages : le script de la page s'exécute, aucun refus
dans le journal ; avec une empreinte fausse le script est refusé (contrôle négatif) ; un `<script>`
ajouté à la page est refusé pendant que le script légitime continue de tourner.

Une réserve : la page d'observabilité pose des largeurs de barres par attribut `style`. Ces attributs
sont autorisés (`style-src-attr 'unsafe-inline'`), les scripts ne le sont jamais.

## S3 — CI sans contrôle de vulnérabilités ni permissions minimales

**Preuve** : `.github/workflows/ci.yml`.

- Aucune étape `npm audit` : 23 vulnérabilités ont pu s'accumuler sans qu'aucun contrôle ne rougisse.
- Pas de bloc `permissions` : le jeton du workflow hérite des droits par défaut du dépôt.
- `actions/checkout@v4` et `actions/setup-node@v4` sont désignés par une étiquette mobile. L'incident
  TanStack de mai 2026 est passé par la CI d'un dépôt ([source](https://www.copilotkit.ai/blog/tanstack-supply-chain-attack-and-how-to-lock-down-github-actions)).
- `npm ci` exécute les scripts d'installation des dépendances.

**Remède appliqué le 2026-11-12** : `permissions: contents: read`, étape `npm run audit:gate`
bloquante, exécutions concurrentes annulées, délai de 20 minutes, et les deux actions désignées par
leur commit (l'étiquette `v4` est rappelée en commentaire). Les quatre règles de structure sont
tenues par un test, donc par l'étape de tests existante.

**Reste ouvert** : aucune mise à jour automatique des dépendances. Dependabot vise la branche par
défaut, or le développement vit sur `refactor/cleanup-20260810` : il faudra le configurer le jour où
cette branche rejoint `main`.

## S4 — `DASHBOARD_TOKEN` sans longueur minimale

**Preuve** : `authorizeDashboard` (`src/api/dashboard.route.ts`) accepte tout jeton non vide, alors que
`MASTRA_API_TOKEN` exige 32 caractères (`MIN_API_TOKEN_LENGTH`). Le jeton de production en fait 32.

**Remède appliqué le 2026-11-12** : la même borne, sur la même constante. Un jeton trop court rend
503, comme un jeton absent.

## S5 — Déclarations de dépendances inexactes

**Preuve** : `npx knip`, et lecture de `package.json`.

- `ai` est importé à l'exécution (`src/shared/llm/model-health.ts`) mais déclaré en `devDependencies`.
  Le bundle l'embarque quand même ; un démarrage après `npm ci --omit=dev` échouerait.
- `@types/nodemailer` et `@types/pdfmake` sont en `dependencies`.
- `@types/node` est en 26 alors que le runtime est en 22 : le compilateur accepte des API absentes.
- `mastra` (CLI de build) et `@mastra/deployer-vercel` sont en `dependencies`. Ce sont eux qui
  apportent la vulnérabilité critique. Les déplacer demande de vérifier le build Vercel : lot à part.
- `jszip` et `@mastra/schema-compat` sont importés par des tests sans être déclarés.
- `@noble/hashes` est déclaré et n'est importé nulle part.

**État au 2026-11-13** :

- `mastra` (CLI de build) est passé en `devDependencies`, **sans changer aucune version** : le
  fichier de verrouillage du commit précédent a été repris tel quel, et la comparaison paquet par
  paquet ne montre que des paquets reclassés « développement ». Le build Vercel installe les
  dépendances de développement (`tsc` en est une), et le bundle ne contient plus la CLI. Effet :
  la vulnérabilité **critique** (`shell-quote`) et quatre autres avis sortent de la production.
- `nodemailer` monté de 9.1.1 à **10.2.1** (douze avis, tous corrigés avant 10.1.4). Seule rupture
  annoncée par la 10.0 : Node 20 minimum. Le paquet est double (`require` et `import`), chargé en
  mode strict (`--no-experimental-require-module`) puis embarqué et démarré par `verify:bundle`.
- `@types/node` aligné sur le runtime (**22.20.5**) : le compilateur accepte le code tel quel, donc
  aucune API de Node 23+ n'est employée.
- `@mastra/schema-compat`, importé par un test, est déclaré.
- ⚠️ `@noble/hashes` n'est **pas** inutilisé, contrairement à ce que disait ce constat : le build le
  recopie dans le bundle (`MODULES_TO_COPY` de `scripts/fix-vercel-output.js`). Il reste déclaré.
- `@mastra/deployer-vercel` reste en `dependencies` : `src/mastra/index.ts` l'importe.

Vulnérabilités des dépendances de production : **23 → 17 → 8** (0 critique, 3 hautes : `@mastra/core`,
`@modelcontextprotocol/server`, `zod`, toutes fermées par le lot de montée de Mastra). Avis acceptés :
9 → 3.

## S6 — Conditions des fournisseurs de modèles

Constat du rapport du 2026-11-09, toujours ouvert : le palier gratuit de Gemini autorise
l'entraînement et la relecture humaine, le « Free mode » de Mistral aussi (un opt-out existe). Ce sont
des gestes dans les consoles, pas du code. Voir `reports/Ameliorations tous plans.md`, section 0.

## S7 — `audit_logs` sans rétention

**Preuve** : aucune suppression de `audit_logs` dans `src/` ; le cron purge la connaissance et les
emails en attente, pas l'audit. Chaque ligne `AGENT_RUN` porte l'identifiant Slack de son auteur.

**Exposition** : la page d'observabilité ne lit que 14 jours. Tout ce qui est plus ancien n'a plus
d'usage et reste nominatif. Le principe de minimisation demande une borne.

**Remède proposé** : une purge au cron, bornée par une constante (90 jours), sur le modèle de
`PENDING_EMAIL_TTL_MS` — inconditionnelle, sans variable à poser. **Non appliqué** : supprimer des
données de production demande un accord explicite.

## S8 — Zod 3 épinglé

**Preuve** : avis GHSA-mrhx-c7xc-m3w5 (épuisement mémoire sur une collection contrainte trop grande),
sans correctif sur la branche 3.x ; le correctif est en 4.6.6.

**Exposition** : faible. Les entrées validées viennent du modèle (arguments d'outil) ou d'un appelant
authentifié ; le corps Slack est borné par la plateforme.

**Remède** : migrer vers Zod 4. Mastra accepte les deux branches depuis mars 2026. L'épinglage date
d'un défaut du parseur de l'AI SDK : à re-tester, dans le même lot que la montée de Mastra.

## S9 — Essais répétés d'un jeton

Aucun plafond sur les 401 de `/dashboard/metrics` et `/observability/signals`. Avec 32 caractères
aléatoires l'attaque est hors de portée ; le remède propre est une règle de débit du pare-feu Vercel
sur ces deux chemins (geste de console), pas un compteur par instance.

## S10 — Node local

`node --version` rend 22.14.0. Les nouvelles versions de plusieurs dépendances exigent 22.18 ou 22.22.
La CI et Vercel prennent le dernier 22.x ; seul le poste local est en retard.

## Ce qui a été vérifié et qui tient

| Point | Vérification |
| --- | --- |
| Signature Slack | `timingSafeEqual`, rejet au-delà de 5 minutes |
| Jetons | Comparaison en temps constant sur empreinte SHA-256 |
| `/api/*` sans jeton | 401 en production |
| Cron sans secret | 401 en production |
| CORS | `origin: []` |
| SQL | Gabarit paramétré partout ; aucun `sql.raw` |
| Recherche plein texte | Termes extraits, cités, plafonnés (`fts-query.ts`) |
| Exécution dynamique | Aucun `eval`, `new Function`, `child_process` |
| Secrets dans git | Aucun sur sept motifs, tout l'historique |
| HSTS | Posé par Vercel, deux ans, `preload` |
