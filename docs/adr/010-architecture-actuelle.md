# ADR-010 : Architecture actuelle — ce qui remplace les ADR 001 à 005

## Statut

Accepté — 2026-12-11. Remplace [ADR-001](001-architecture-et-stack-technique.md) à
[ADR-005](005-workflows-et-orchestration.md) (série numérotée) et `ADR-001.md` à `ADR-005.md`
(série `ADR-00N.md`, rédigée en parallèle). Ces dix fichiers décrivent le projet tel qu'il était
au démarrage ; ils restent en place comme trace de l'historique, avec une mention de statut.

## Contexte

Les deux séries d'ADR initiaux ne décrivent plus le dépôt : ils parlent de `src/agents/`,
`src/workflows/`, `src/config/`, de trois agents, de quatre workflows, de SQLite local et d'OpenAI.
Le dépôt a depuis été restructuré par feature, plusieurs capacités ont été retirées, et la source de
vérité sur le « pourquoi » est devenue `docs/conception/` (une page par feature). Un lecteur qui
s'en tient aux ADR 001–005 se trompe sur presque tout.

## Décision

Ce qui est vrai à la date de l'ADR, et qui fait foi à la place des dix ADR initiaux :

- **Structure** : Screaming Architecture par feature, `src/features/<feature>/{domain,application,
  infrastructure}`. Onze features : `attachment`, `conversation`, `dashboard`, `directory`,
  `document`, `employee`, `knowledge`, `notification`, `observability`, `onboarding`,
  `recruitment`. Le transverse vit dans `src/shared/`, `src/infrastructure/database/` et `src/api/`.
  La règle de dépendance (le domaine ne dépend de rien) est verrouillée par
  `tests/unit/quality/architecture.test.ts`.
- **Câblage** : les factories ne sont assemblées qu'en un seul endroit, `src/mastra/index.ts`.
- **Agents (5 enregistrés)** : `onboardingOrchestrator`, `notificationAgent`, `knowledgeAgent`,
  `recruitmentAgent`, `documentReaderAgent`. `questionnaireEngine` et la feature `questionnaire`
  ont été supprimés le 2026-08-14.
- **Workflows (1 enregistré)** : `employeeOnboardingWorkflow`. Les trois autres décrits par
  l'ancien ADR-005 ont été retirés le 2026-08-12 : ils se déclaraient réussis sans effectuer
  d'entrée-sortie.
- **Modèles** : chaîne de repli à trois maillons dont l'ordre est le contrat, définie une seule
  fois dans `src/shared/llm/model-fallback.ts` (`resolveModelIds`). OpenAI n'en fait plus partie.
- **Données** : Turso / LibSQL avec Drizzle, schéma découpé en fichiers `schema-*.ts` sous
  `src/infrastructure/database/`. Le DDL de production est appliqué à la main, avec accord
  explicite et avant tout déploiement ; `drizzle-kit push` se bloque sur une base distante.
- **Notifications** : transport email par SMTP (voir [ADR-006](006-fournisseur-email-smtp.md)) et
  Slack. Les canaux `in_app`, `teams`, `push`, `sms` et `webhook` n'ont aucun transport et ont été
  retirés du schéma des outils. L'envoi différé repose sur un cron quotidien (`/internal/reminders/
  dispatch`), pas sur un polling.
- **Rétention** : voir [ADR-007](007-retention-des-donnees-de-candidature.md).
- **Qualité structurelle** : voir [ADR-008](008-regles-de-structure-du-code.md) et
  [ADR-009](009-deplacement-de-fichiers-hors-du-service-de-langage.md).
- **Hébergement** : voir [ADR-011](011-hebergement-dokploy.md).

## Conséquences

- Les dix ADR initiaux ne sont ni modifiés ni supprimés (règle du dépôt) ; leur seule mise à jour est
  une ligne de statut renvoyant ici.
- Cet ADR date un état. Quand une décision citée change, un nouvel ADR est créé : ce fichier ne se
  met pas à jour en silence.
- Les comptes (features, agents, workflows) sont dérivables du code ; en cas de doute, c'est
  `src/mastra/index.ts` et `ls src/features` qui font foi.
