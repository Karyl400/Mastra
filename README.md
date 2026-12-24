# Marcel — Kisso Onboarding

Assistant Slack de **Kisso Industries**. Marcel accueille les nouveaux salariés, produit des
documents, envoie des notifications, prépare le recrutement (entretiens, créneaux, bilans) et
répond à des questions sur les canaux, les documents déposés et, si on l'allume, sur Internet.

Slack est l'interface de conversation. Trois pages web existent à côté, toutes en lecture ou en
réservation : le tableau de bord `/dashboard`, le tableau de bord de recrutement
`/dashboard/recruitment` et la page de réservation de créneau `/reserver/<jeton>` pour les
candidats. Le service tourne comme un **processus Node permanent sur Dokploy**
(`https://marcel.zero.labs.kisso.app`) ; l'ancien mode fonction serverless Vercel reste
disponible (voir [Déploiement](#déploiement)).

> Ce fichier décrit le **dépôt**, pas la production. Les deux divergent : avant de conclure sur
> un comportement observé dans Slack, vérifier ce qui tourne (`/health`, journal de déploiement).
> Tout chiffre ci-dessous se recalcule dans le code ; les commandes pour le faire sont données.

---

## Ce que Marcel sait faire

Six agents Mastra, enregistrés dans `src/mastra/index.ts`. Le routage d'un message vers un
agent est du code déterministe (`notification/domain/services/agent-routing.ts`), pas un choix
du modèle.

| Agent | Rôle | Outils |
| --- | --- | --- |
| `onboardingOrchestrator` | Accueil, dossiers employés (lecture), documents PDF/DOCX | `getEmployeeProfile`, `updateOnboardingStatus`, `generateDocument`, `inviteToChannel` (manager seul), recherches par nom et email |
| `notificationAgent` | Email, message Slack, rappels programmés | `sendNotification`, `scheduleReminder`, `getNotificationHistory`, lectures d'annuaire |
| `knowledgeAgent` | Ce qui s'est dit dans les canaux, qui s'occupe de quoi | `searchKnowledge`, `getChannelHistory`, `getUserConversations`, `listChannels`, `findExpertise` |
| `recruitmentAgent` | Convocation, annulation, report d'entretien, proposition de créneaux (jamais d'envoi sans « oui ») | `scheduleCandidateInterview`, `cancelCandidateInterview`, `rescheduleCandidateInterview`, `offerInterviewSlots` ; aucune lecture agrégée |
| `documentReaderAgent` | Lire un PDF, DOCX ou Markdown déposé dans Slack, avec recherche par passages | `readAttachment` |
| `researchAgent` | Recherche sur Internet, sources citées | `searchWeb` |

Plusieurs fonctions s'activent par une variable d'environnement et sont **éteintes par défaut** :

| Fonction | Interrupteur | Condition |
| --- | --- | --- |
| Recherche Internet (SearXNG) | `WEB_SEARCH=on` | `SEARXNG_URL` renseignée ; voir `docs/plans/2026-12-24-searxng-dokploy.md` |
| Recherche par passages dans les documents (embedding local) | `DOCUMENT_EMBEDDINGS=on` | table `attachment_chunks` appliquée ; scope Slack `files:read` |
| Cache sémantique | `SEMANTIC_CACHE=shadow` puis `on` | table `semantic_cache` appliquée ; voir `docs/plans/2026-12-24-cache-semantique-realisation.md` |
| Pages du tableau de bord | `DASHBOARD_PAGES` | liste des pages ouvertes |

Plusieurs court-circuits répondent **sans appel de modèle** (salutation, détresse, demande
d'effacement, mémorisation explicite, formulaire de profil…) : ils ne coûtent aucun token.

---

## Démarrage rapide

```bash
git clone <url-du-dépôt> && cd mastra
npm ci
cp .env.example .env      # puis renseigner les variables
npm run db:init           # crée data/kisso.db à partir du schéma Drizzle
npm run dev               # serveur local + playground Mastra
```

**Prérequis** : Node.js `>=22.13.0`, `sqlite3` en ligne de commande pour `db:init`, un compte
Turso pour la base distante.

Vérifier une installation (les quatre doivent être muets) :

```bash
npm run typecheck && npm run lint && npm run test:unit && npm run structure
```

---

## Variables d'environnement

La liste complète et commentée est `.env.example` ; un test (`env-example-completeness`) fait
échouer la suite si une variable lue par le code n'y figure pas. Il n'existe **aucune validation
centralisée** : chaque module lit `process.env` à son point d'usage, et seule `DATABASE_URL`
fait échouer le démarrage. Ne jamais journaliser la valeur d'une clé, seulement sa présence.

| Groupe | Variables | Si elles manquent |
| --- | --- | --- |
| Base | `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | **Le démarrage échoue** sans `DATABASE_URL` |
| Modèles (ordre = contrat) | `GOOGLE_GEMINI_API_KEY` → `GROQ_API_KEY` → `MISTRAL_API_KEY` | maillon sauté ; les trois absents : le démarrage lève |
| Slack | `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_TEAM_ID` | aucun message ne part / tout est refusé en 401 |
| Autorisation | `AUTHZ_ENFORCE` | décision calculée mais jamais appliquée |
| API | `MASTRA_API_TOKEN` | les routes `/api/*` refusent tout |
| Email | `SMTP_*` (primaire), `BREVO_API_KEY` (repli), `NOTIFICATION_FROM` | aucun transport |
| Tableaux de bord | `DASHBOARD_TOKEN`, `DASHBOARD_LOGIN_DOMAINS`, `DASHBOARD_ADMIN_EMAILS`, `DASHBOARD_PAGES` | le jeton absent : refus 503 (fail-closed) |
| Rappels | `CRON_SECRET` | `/internal/reminders/dispatch` refuse (503), aucun rappel ne part |
| Fonctions optionnelles | `DOCUMENT_EMBEDDINGS`, `WEB_SEARCH`, `SEARXNG_URL`, `SEMANTIC_CACHE` | éteintes |
| Hébergement | `DEPLOY_TARGET=node`, `PUBLIC_BASE_URL`, `PORT` | mode Vercel par défaut |
| Fuseau | `RECRUITMENT_TIMEZONE`, `DISPLAY_TIMEZONE` | `Africa/Lagos` |

Gmail exige un **mot de passe d'application** de 16 caractères, jamais le mot de passe du compte.

---

## Architecture

Architecture hexagonale par feature (*screaming architecture*) : chaque contexte métier vit sous
`src/features/<nom>/` et suit les mêmes trois couches.

```
src/
├── features/              contextes métier, tous bâtis sur le même moule
│   ├── attachment/          lecture de documents déposés, passages indexés
│   ├── conversation/        mémoire du fil : fenêtrage en tokens, TTL 60 min
│   ├── dashboard/           indicateurs en lecture seule, aucun agent
│   ├── directory/           annuaire Slack, rôles, frontière d'autorisation
│   ├── document/            rendu PDF et DOCX depuis un modèle logique unique
│   ├── employee/            dossiers employés
│   ├── knowledge/           lecture de canaux, faits retenus, extraits par saillance
│   ├── notification/        email et Slack, routage, limitation de débit, rappels
│   ├── observability/       signaux lus dans le journal d'audit
│   ├── onboarding/          parcours d'accueil, entretien, email de bienvenue
│   ├── recruitment/         entretiens, créneaux, retours d'entretien, bilans
│   ├── research/            recherche Internet (port, adaptateur SearXNG, quota)
│   └── semantic-cache/      réponses réutilisées par similarité (éteint par défaut)
├── shared/                transverse, sans dépendance vers une feature
├── infrastructure/        connexion base, schéma Drizzle, journal d'audit
├── api/                   routes HTTP : Slack, tableaux de bord, réservation, cron
└── mastra/                câblage : index.ts et les *-wiring.ts — le seul endroit où l'on instancie
```

Une feature se décompose ainsi :

```
features/<nom>/
├── domain/           TypeScript pur, aucun import de framework
│   ├── entities/ · value-objects/
│   ├── services/       règles pures, testables sans E/S
│   └── ports/          interfaces des dépôts et services externes
├── application/      ce que Mastra consomme
│   ├── agents/ · tools/ · workflows/ · services/ · dtos/ · mappers/
└── infrastructure/   implémentations des ports
    ├── repositories/   drizzle-*.repository.ts et in-memory-* (doublures de test)
    ├── providers/ · services/
    └── handlers/       entrées événementielles
```

**Règle de dépendance** : `domain` ne dépend de rien ; `application` dépend de `domain` ;
`infrastructure` implémente les ports. `tests/unit/quality/architecture.test.ts` la vérifie, y
compris à travers `src/shared/`.

**Règles de structure**, tenues par un cliquet (`npm run structure`, ADR-008 puis ADR-012) :
150 lignes par fichier, 5 fonctions par fichier, 30 lignes par fonction, 15 fichiers de code par
dossier. Les dépassements hérités sont listés dans `scripts/structure/baseline.json` ; la liste
ne peut que rétrécir.

**Pas de commentaire explicatif dans `src/`** : le *pourquoi* vit dans `docs/conception/`
(test `comments-live-in-docs`). Les dossiers de `src/` portent aussi, hors versionnement, des
pages `code.md` et `explication.md` écrites pour qui découvre le code ; elles ne sont pas dans
git.

---

## Tests et qualité

| Commande | Effet |
| --- | --- |
| `npm run test:unit` | Suite unitaire (329 fichiers, ~3 900 tests au dernier relevé). À lancer après chaque modification |
| `npm run typecheck` | `tsc --noEmit`, `scripts/` inclus |
| `npm run lint` | ESLint, zéro warning est un invariant |
| `npm run structure` | Cliquet des quatre règles de structure ; `-- --write` réécrit la liste quand elle s'améliore |
| `npm run cycles` | Cycles d'import (`madge`) |
| `npm run audit:gate` | Vulnérabilités de production contre `scripts/security/accepted-advisories.json` |
| `npm run eval` | Jeu d'évaluation du routage |
| `npm run test:integration` | ⚠️ appels réels aux fournisseurs, consomme du quota, non lancé par la CI |

Les dépôts `in-memory-*` servent de doublure ; on ne mocke jamais Drizzle à la main. Le même
test de contrat s'exécute sur les deux implémentations d'un port.

---

## Exploitation

| Commande | Effet |
| --- | --- |
| `npm run db:ddl -- scripts/ddl/<fichier>.sql` | Applique un DDL sur la base distante. **À faire avant le déploiement** qui en dépend |
| `npm run probe:authz` | Qui perdrait quoi si `AUTHZ_ENFORCE` était posé (lecture seule) |
| `npm run role:set` | Inventaire des rôles ; `-- --email <x> --apply` pour désigner |
| `npm run directory:sync` · `directory:show` | Annuaire Slack (dry-run par défaut) |
| `npm run profile:invite` | Invite au formulaire de profil (dry-run par défaut) |
| `npm run probe:replies` | Vérifie les court-circuits déterministes, zéro token |
| `npm run knowledge:forget` | Effacement de la base de connaissance |

Trois commandes **agissent réellement** : `smoke:email` envoie un vrai email, `probe:erasure`
supprime des données, `directory:prune -- --apply` retire des lignes. `db:push` se bloque
contre une base `libsql://` distante : ne pas l'utiliser en production.

Les schémas de production sont appliqués par fichiers DDL rejouables (`scripts/ddl/`), jamais
par `drizzle/`, dont les migrations sont désynchronisées du schéma.

---

## Déploiement

**Dokploy (mode actuel).** Image `Dockerfile` en deux étages, `DEPLOY_TARGET=node`, port 4111,
processus permanent. Slack pointe vers `https://marcel.zero.labs.kisso.app/slack/events` et
`/slack/interactions`. Santé : `/health`. Le cron quotidien des rappels est une tâche Dokploy qui
appelle `/internal/reminders/dispatch` avec `CRON_SECRET`. Décision : `docs/adr/011-hebergement-dokploy.md`.

**Vercel (mode historique).** Sans `DEPLOY_TARGET`, `npm run build:prod` produit un bundle
élagué et vérifié (`verify:bundle`), déployé par `npm run deploy:safe`. Une seconde fonction sans
dépendance, le portier d'accusé de réception, répond à Slack en moins de 3 secondes avant de
réexpédier la requête ; sur un processus permanent il n'a plus de raison d'être.

Ordre à respecter : **DDL appliqué, puis déploiement**. Un déploiement qui nomme une colonne ou
une table absente échoue bruyamment.

### Configuration Slack

L'URL des événements est `/slack/events`, **pas** `/api/slack-events` : le préfixe `/api` est
réservé par `@mastra/server` et le démarrage échoue si une route personnalisée l'utilise. Trois
réglages ont déjà rendu le bot muet : **Socket Mode désactivé**, `messages_tab_enabled` à `true`
dans *App Home*, et **réinstallation de l'app après tout changement de scope**. Détail :
`docs/SLACK_BOT_SETUP.md`.

---

## Contribuer

1. Lire un fichier en entier avant de le modifier.
2. Test rouge, puis vert, puis refactor.
3. `typecheck`, `lint`, `test:unit` et `structure` verts avant chaque commit.
4. Aucun commentaire explicatif dans `src/` : le pourquoi va dans `docs/conception/`, dans le
   **même commit** que la décision. Une entrée s'ancre sur une déclaration, jamais sur un numéro
   de ligne.
5. Ne jamais modifier un ADR existant : en créer un nouveau.
6. Documentation en français, **code et identifiants en anglais**.

### Les documents à lire

| Document | Ce qu'il répond | Nature |
| --- | --- | --- |
| [`docs/PROJET.md`](docs/PROJET.md) | Le produit : but, capacités, spécificités | daté |
| [`docs/architecture.md`](docs/architecture.md) | Vue d'ensemble de l'architecture | daté |
| [`docs/conception/`](docs/conception/) | Le *pourquoi* du code, une page par feature | vivant |
| [`docs/adr/`](docs/adr/) | Décisions d'architecture (011 : Dokploy, 012 : limites de structure) | figé |
| [`docs/api.md`](docs/api.md) | Les routes HTTP | daté |
| [`docs/regles-tool-design.md`](docs/regles-tool-design.md) | Règles de conception des outils | daté |
| [`docs/plans/`](docs/plans/) | Plans de réalisation, un par lot, datés | daté |
| [`docs/SLACK_BOT_SETUP.md`](docs/SLACK_BOT_SETUP.md) | Configurer l'app Slack | daté |
| [`docs/notions-agentiques.html`](docs/notions-agentiques.html) | Les notions, hors du temps | intemporel |
| [`docs/journal/`](docs/journal/index.html) | Le parcours jour par jour | historique |
| `CLAUDE.md` | Les pièges et conventions pour qui travaille dans le dépôt | vivant |

Un document « daté » porte sa date en tête : ses chiffres sont ceux de ce jour-là.

---

## Pile technique

| Élément | Valeur |
| --- | --- |
| Runtime | Node.js `>=22.13.0`, ESM |
| Langage | TypeScript 6, mode strict |
| Framework | Mastra `@mastra/core` 1.57 |
| Modèles | Gemini `gemini-3.5-flash` → Groq `openai/gpt-oss-120b` → Mistral `ministral-8b-2512` (source unique : `src/shared/llm/model-fallback.ts`) |
| Base | Turso / LibSQL + Drizzle ORM 0.45 |
| Validation | Zod `3.25.76`, **version épinglée** |
| Tests | Vitest 4 |
| Slack | `@slack/web-api` 8 |
| Email | `nodemailer` (SMTP, primaire), Brevo (repli, adaptateur HTTP écrit à la main) |
| Documents | `pdfmake` 0.3, `docx` 9.7, extraction PDF/DOCX/Markdown |
| Embeddings locaux | `@huggingface/transformers`, `Xenova/multilingual-e5-small` (éteint par défaut) |
| Recherche Internet | SearXNG auto-hébergé (`deploy/searxng/`) |
| Déploiement | Dokploy (Docker), Vercel en mode historique |
