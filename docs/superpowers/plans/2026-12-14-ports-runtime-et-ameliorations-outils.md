# Ports de runtime d'agents et améliorations d'outils — plan d'implémentation

> **Pour les exécutants :** sous-compétence requise : `superpowers:executing-plans` (ou
> `subagent-driven-development`). Les étapes utilisent des cases `- [ ]`.

**Objectif :** qu'aucun fichier hors d'un adaptateur unique n'importe un framework d'agents, et
appliquer les améliorations d'outils A1, A2, A3, A6, A7, A8, A9, A10 (A5 est faite ; A4 attend une
maquette).

**Architecture :** ports en TypeScript pur dans `src/shared/agent-runtime/` ; adaptateurs sous
`src/infrastructure/agent-runtimes/<nom>/` (`fake`, `mastra`) ; câblage unique dans
`src/mastra/index.ts`. Un cliquet (test d'architecture) interdit `@mastra/*` hors de l'adaptateur,
avec une dette nommée qui ne peut que rétrécir.

**Pile :** TypeScript 6 strict, Zod 3.25.76 (épinglé), Mastra 1.57, Vitest 4.

**Spec :** `docs/superpowers/specs/2026-12-11-independance-framework-et-canaux-design.md`
(§4, §5, §6, §13). Décisions §8 (1–8) et §13.4 (9–12) : recommandations de la spec retenues.

## Contraintes globales

- Après CHAQUE tâche : `npm run typecheck && npm run test:unit` verts, puis un commit (sans push).
- Aucun commentaire explicatif dans `src/` (`comments-live-in-docs.test.ts`) ; le pourquoi va dans
  `docs/conception/<feature>.md`, ancré sur la déclaration, dans le MÊME commit.
- Règles de structure ADR-008 : 100 lignes / 5 fonctions par fichier, 20 lignes par fonction,
  10 fichiers par dossier (`npm run structure`).
- Factories injectées ; aucune instanciation au niveau module dans `features/`.
- Aucun DDL de production, aucun push, aucun déploiement sans accord explicite.
- Zod 3.25.76 : pas de `z.discriminatedUnion`, pas de `\p{L}` dans les schémas d'outils.
- Commit : message se terminant par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Aucune régression de tokens : un schéma d'outil ne grossit pas (`kisso-token-budget`).

## Ordre

Phase A (ports) T1–T6 → Phase B (A6, A2, A7, A3) T7–T10 → Phase C (migration des outils/agents)
T11–T14 → Phase D (shared, modèles, cliquet) T15–T17 → Phase E (A8, A9, A10, A1, JobQueue,
workflow, `resume`) T18–T23.

---

## Phase A — Les ports

### Tâche 1 : types des ports

**Fichiers :**
- Créer : `src/shared/agent-runtime/tool-spec.ts`, `agent-spec.ts`, `agent-run.ts`,
  `agent-runner.ts`, `request-scope.ts`, `index.ts`
- Test : `tests/unit/agent-runtime/ports-shape.test.ts`

**Interfaces — produit :**
```ts
// tool-spec.ts
export type ToolEffect = 'read' | 'write-internal' | 'write-external';
export type ToolRight = 'self' | 'manager';
export interface ToolCallContext { readonly request: RequestScope | undefined }
export interface ToolSpec<I = unknown, O = unknown> {
  readonly id: string;
  readonly description: string;
  readonly effect: ToolEffect;
  readonly requiresApproval: boolean;
  readonly requiredRight?: ToolRight;
  readonly optionalFieldsSafe: boolean;
  readonly inputSchema: ZodType<I>;
  readonly outputSchema?: ZodType<O>;
  readonly execute: (input: I, ctx: ToolCallContext) => Promise<O>;
}
// request-scope.ts
export interface RequestScope {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}
// agent-spec.ts
export interface RunBounds { readonly maxSteps: number; readonly deadlineMs: number }
export interface AgentSpec {
  readonly id: string;
  readonly instructions: string;
  readonly tools: readonly ToolSpec[];
  readonly bounds: RunBounds;
}
// agent-run.ts
export type RunStatus = 'completed' | 'suspended' | 'cut';
export interface ToolCallRecord { readonly name: string; readonly input: unknown }
export interface AgentRun {
  readonly runId: string;
  readonly status: RunStatus;
  readonly text: string;
  readonly toolCalls: readonly ToolCallRecord[] | null;
  readonly usage: { readonly inputTokens: number; readonly outputTokens: number } | null;
  readonly steps: number | null;
  readonly suspension: { readonly tool: string; readonly input: unknown } | null;
}
// agent-runner.ts
export interface ChatMessage { readonly role: 'system' | 'user' | 'assistant'; readonly content: string }
export interface RunOptions { readonly request?: RequestScope; readonly bounds?: Partial<RunBounds> }
export type ApprovalDecision = 'approve' | 'deny';
export interface RunnerCapabilities { readonly resume: boolean; readonly classify: boolean }
export interface AgentRunner {
  readonly capabilities: RunnerCapabilities;
  run(agent: AgentSpec, messages: readonly ChatMessage[], options: RunOptions): Promise<AgentRun>;
  resume(runId: string, decision: ApprovalDecision): Promise<AgentRun>;
}
export const MAX_TOOLS_PER_AGENT = 15;
export const DEFAULT_BOUNDS: RunBounds = { maxSteps: 8, deadlineMs: 60_000 };
```

- [ ] **Step 1 : test rouge.** `ports-shape.test.ts` importe `DEFAULT_BOUNDS`, `MAX_TOOLS_PER_AGENT`
  depuis `src/shared/agent-runtime` et vérifie `DEFAULT_BOUNDS` = `{ maxSteps: 8, deadlineMs: 60000 }`,
  `MAX_TOOLS_PER_AGENT` = 15.
- [ ] **Step 2 :** `npx vitest run tests/unit/agent-runtime/ports-shape.test.ts` → FAIL (module absent).
- [ ] **Step 3 :** écrire les six fichiers ci-dessus (types ci-dessus, `index.ts` réexporte tout).
- [ ] **Step 4 :** test vert ; `npm run typecheck && npm run test:unit` (le test d'architecture
  couvre `src/shared/` : aucun import de feature ni de `@mastra`).
- [ ] **Step 5 :** commit `feat(agent-runtime): ports ToolSpec, AgentSpec, AgentRunner, RequestScope`.

### Tâche 2 : règles de fabrique d'`AgentSpec`

**Fichiers :** créer `src/shared/agent-runtime/define-agent.ts` ; test
`tests/unit/agent-runtime/define-agent.test.ts`.

**Produit :** `defineAgent(input: { id; instructions; tools: ToolSpec[]; bounds?: Partial<RunBounds> }): AgentSpec`
qui LÈVE si : plus de `MAX_TOOLS_PER_AGENT` outils ; un `write-external` avec
`requiresApproval === false` sans `requiredRight` ; un agent portant à la fois un outil dont l'id
est dans la liste `AGGREGATE_READ_TOOLS` (`getChannelHistory`, `getUserConversations`) et un
`write-external` (quarantaine de §4.2 d'`outbound-tool-quarantine.ts`).

- [ ] **Step 1 :** tests rouges : (a) 16 outils → lève `/au plus 15/` ; (b) `write-external` sans
  approbation ni droit → lève ; (c) lecture agrégée + `write-external` → lève ; (d) cas valide rend
  la spec avec `DEFAULT_BOUNDS` fusionnés.
- [ ] **Step 2 :** FAIL. **Step 3 :** implémenter (une fonction par règle, ≤ 20 lignes chacune).
- [ ] **Step 4 :** `npm run typecheck && npm run test:unit`. **Step 5 :** commit
  `feat(agent-runtime): defineAgent applique plafond d'outils et quarantaines`.

### Tâche 3 : `FakeRunner` et suite de contrat

**Fichiers :**
- Créer : `src/infrastructure/agent-runtimes/fake/fake-runner.ts` (scénario : liste de pas
  `{ toolCall?: {name,input}; text?: string; suspend?: boolean }`, exécute réellement les
  `ToolSpec.execute` avec `request`), `tests/unit/agent-runtime/agent-runner-contract.ts`
  (export `agentRunnerContract(label, makeRunner)`), `tests/unit/agent-runtime/fake-runner.test.ts`
  (appelle la suite).

**La suite de contrat vérifie :** texte rendu ; `toolCalls` porte le bon `name` et `input` ;
`toolCalls: null` quand la trace est déclarée illisible (scénario `unreadableTrace`) ; erreur d'un
outil propagée telle quelle ; `RequestScope` lisible par l'outil ; `status: 'cut'` au-delà de
`maxSteps` ; `suspended` puis `resume('approve')` exécute l'outil, `resume('deny')` ne l'exécute
pas (seulement si `capabilities.resume`).

- [ ] **Steps :** test (suite de contrat) → FAIL → implémenter `FakeRunner` → vert → suite
  complète → commit `feat(agent-runtime): FakeRunner et suite de contrat AgentRunner`.

---

## Phase B — Améliorations d'outils indépendantes du framework

### Tâche 4 (A6 + décision 11) : effets à trois valeurs

**Fichiers :** modifier `src/shared/agent-capabilities.ts` (`TOOL_EFFECTS` → `'read' |
'write-internal' | 'write-external'` ; `toolsWithEffect`, `isActingTool` inchangés dans leur sens :
acting = tout sauf `read`) ; `src/features/knowledge/domain/services/outbound-tool-quarantine.ts`
et `recruitment/.../read-tool-quarantine.ts` (lisent `isActingTool`/`toolsWithEffect`) ; tests
`tests/unit/quality/tool-contracts.test.ts`, `knowledge-agent.test.ts` ; `docs/regles-tool-design.md`
(ligne A6 « faite », réécrire aussi les passages obsolètes sur les préfixes, lignes ~150 et ~312).

Classement : `write-external` = `sendNotification`, `generateDocument`, `inviteToChannel` ;
`write-internal` = `scheduleReminder`, `updateOnboardingStatus`, `scheduleCandidateInterview` ;
les dix autres `read`.

- [ ] Test rouge : tout outil câblé a un effet parmi les trois ; les trois `write-external` ci-dessus
  sont bien tels ; `isActingTool('scheduleReminder') === true`. → FAIL → implémenter → vert → commit
  `refactor(tools): effets à trois valeurs (A6)`.

### Tâche 5 (A2) : union des `reason` et `outputSchema`

**Fichiers :** `src/shared/tool-reasons.ts` (déjà `TOOL_REASONS`, `ToolReason`, alias) ; créer
`src/shared/tool-output.ts` : `export const reasonSchema = z.enum(TOOL_REASONS)` et
`export function refusalSchema() { return z.object({ found/saved/sent: z.boolean().optional(), reason: reasonSchema.optional() }).passthrough() }` ;
test `tests/unit/shared/tool-output.test.ts` (un `reason` hors liste est rejeté ; les 5 synonymes
de `TOOL_REASON_ALIASES` n'existent plus comme valeurs valides).

- [ ] Recenser par `grep -rn "reason:" src/features/*/application/tools` les `reason` émis ; chacun
  absent de `TOOL_REASONS` est soit ajouté, soit remplacé par son alias canonique. Test rouge,
  correction, vert, commit `refactor(tools): reasons typés par une union unique (A2)`.
- [ ] `outputSchema` n'est posé qu'à la migration de chaque outil (T11–T12), jamais en bloc.

### Tâche 6 (A7) : trace durable par appel d'outil

**Fichiers :** créer `src/shared/agent-runtime/with-tool-trace.ts`
(`withToolTrace(spec, sink: ToolTraceSink): ToolSpec`) ; `src/shared/audit-actions.ts` (action
`TOOL_CALL`) ; test `tests/unit/agent-runtime/with-tool-trace.test.ts`.

`ToolTraceSink.record({ tool, status: 'served'|'blocked'|'error', reason?, durationMs, runId? })`.
Le statut vient de `classifyToolOutcome` (réutilisé, pas réécrit). Le sink de production écrit
dans `audit_logs` via `writeAuditLog` ; un échec d'écriture est journalisé, jamais propagé.

- [ ] Test rouge : sortie `{found:false, reason:'no_match'}` → `blocked`/`no_match` ; exception →
  `error` et l'exception est relancée ; durée ≥ 0 ; sink qui lève n'altère pas le résultat.
  → FAIL → implémenter → vert → commit `feat(tools): trace durable par appel d'outil (A7)`.

### Tâche 7 (A3) : bornes par agent et garde-fou de boucle

**Fichiers :** créer `src/shared/agent-runtime/with-loop-guard.ts`
(`withLoopGuard(spec, { maxIdentical: 3 }): ToolSpec`, compteur par `RequestScope` via une clé
`loopCounts`, empreinte = id + JSON canonique des arguments) ; test associé. Au-delà de N appels
identiques dans un même run, l'outil rend `{ blocked: true, reason: 'loop_detected' }` sans
exécuter (ajouter `loop_detected` à `TOOL_REASONS`). Les bornes par agent sont déjà dans
`AgentSpec.bounds` (T1) ; `agentCallBounds` (`agent-pipeline.ts`) les lit à T12.

- [ ] Test rouge : 3 appels identiques passent, le 4ᵉ est bloqué sans appeler `execute` ; des
  arguments différents ne comptent pas ensemble ; deux runs (deux scopes) sont indépendants.
  → FAIL → implémenter → vert → commit `feat(tools): garde-fou de boucle par run (A3)`.

---

## Phase C — Adaptateur Mastra et migration

### Tâche 8 : `toMastraTool`

**Fichiers :** créer `src/infrastructure/agent-runtimes/mastra/to-mastra-tool.ts` ; test
`tests/unit/agent-runtimes/to-mastra-tool.test.ts`.

```ts
export function toMastraTool(spec: ToolSpec) {
  return createTool({
    id: spec.id,
    description: spec.description,
    inputSchema: spec.inputSchema as ZodTypeAny,
    ...(spec.outputSchema ? { outputSchema: spec.outputSchema as ZodTypeAny } : {}),
    execute: async (input, ctx) => spec.execute(input, { request: ctx?.requestContext }),
  });
}
```
`optionalFieldsSafe === false` → ajouter `strict: false` (piège Groq, `getChannelHistory`).
Le test vérifie que l'outil Mastra produit rend exactement la sortie de `spec.execute` et que
`requestContext` arrive comme `request`.

- [ ] Test rouge → implémenter → vert → commit `feat(mastra): adaptateur toMastraTool`.

### Tâche 9 : `MastraRunner`

**Fichiers :** créer `src/infrastructure/agent-runtimes/mastra/mastra-runner.ts` et
`normalize-trace.ts` (lit `chunk.payload.toolName`, rend `null` si la trace est illisible, jamais
`[]` par défaut) ; test : la suite `agentRunnerContract` + un test de normalisation avec la forme
réelle des `toolCalls` de Mastra 1.57. `capabilities = { resume: false, classify: false }` tant que
T22 n'est pas faite.

- [ ] Test rouge → implémenter (cache des `Agent` par `spec.id`, `generate(messages, { requestContext,
  maxSteps, abortSignal })`) → vert → commit `feat(mastra): MastraRunner`.

### Tâche 10 : le pipeline appelle `AgentRunner`

**Fichiers :** modifier `src/features/notification/infrastructure/handlers/agent-pipeline.ts`
(l'appel `agent.generate` à ~ligne 303 devient `runner.run(spec, messages, { request, bounds })`),
`src/mastra/index.ts` (câblage), `docs/conception/notification.md` (ancres). Les tests du handler
existants (doublures d'agent) doivent rester inchangés ou être portés sur `FakeRunner` sans changer
leurs assertions.

- [ ] Lancer d'abord `npm run test:unit` pour la base ; modifier ; mêmes tests verts ; vérifier que
  `readToolCalls` (réconciliation FAIT/NARRATION) lit `AgentRun.toolCalls` et que `null` reste
  `null`. Commit `refactor(pipeline): le handler appelle AgentRunner`.

### Tâche 11 : migration des outils en lecture (10 outils, un commit chacun)

**Recette (identique pour chaque outil) :**
1. Dans `makeXxx(deps)`, remplacer `createTool({…})` par un objet `ToolSpec` : `id`, `description`,
   `inputSchema`, `effect` (T4), `requiresApproval: false`, `optionalFieldsSafe: true` (sauf
   `getChannelHistory` : `false`), `outputSchema` (A2, union `reason` via `reasonSchema`),
   `execute(input, ctx)` où `readSlackContext(ctx.request)` remplace `readSlackContext(ctx.requestContext)`.
2. Le câblage appelle `toMastraTool(withToolTrace(withLoopGuard(spec, …), sink))` (une seule fois,
   dans `src/mastra/index.ts`).
3. Test de l'outil : appeler `spec.execute(input, { request })` sans Mastra ; la sortie est
   inchangée caractère par caractère par rapport à avant.
4. `docs/conception/<feature>.md` : ré-ancrer. `npm run typecheck && npm run test:unit`. Commit
   `refactor(<feature>): <outil> devient une ToolSpec`.

| Outil | Fichier |
| --- | --- |
| findEmployeeByEmail | `src/features/employee/application/tools/find-employee-by-email.ts` |
| findPersonByName | `…/employee/application/tools/find-person-by-name.ts` |
| getEmployeeProfile | `…/employee/application/tools/get-employee-profile.ts` |
| findExpertise | `…/knowledge/application/tools/find-expertise.ts` |
| searchKnowledge | `…/knowledge/application/tools/search-knowledge.ts` |
| listChannels | `…/knowledge/application/tools/list-channels.ts` |
| getUserConversations | `…/knowledge/application/tools/get-user-conversations.ts` |
| getChannelHistory | `…/knowledge/application/tools/get-channel-history.ts` |
| getNotificationHistory | `…/notification/application/tools/get-notification-history.ts` |
| readAttachment | `…/attachment/application/tools/read-attachment.ts` |

### Tâche 12 : migration des outils en écriture (6 outils, mêmes étapes que T11)

Ordre : `updateOnboardingStatus`, `scheduleReminder`, `scheduleCandidateInterview`,
`inviteToChannel`, `sendNotification`, `generateDocument` (les deux derniers en fin : ce sont les
plus lourds). Fichiers : `…/onboarding/application/tools/update-onboarding-status.ts`,
`…/notification/application/tools/{schedule-reminder,invite-to-channel,send-notification}.ts`,
`…/recruitment/application/tools/schedule-candidate-interview.ts`,
`…/document/application/tools/generate-document.ts`. Chaque `write-external` déclare
`requiresApproval` et `requiredRight` conformément à son garde actuel (`canPerformSideEffects`).
`markStepOutcomes` devient un décorateur (`withStepOutcome(spec)`) appliqué par le câblage.

### Tâche 13 : agents → `AgentSpec`

Fichiers : les `makeXxxAgent` des features (`onboarding`, `notification`, `knowledge`,
`recruitment`, `attachment`) rendent `defineAgent({…})` ; `model-fact-summarizer.service.ts`
passe par `AgentRunner` ; les deux quarantaines lisent `ToolSpec.effect`. Le test
`agent-wiring-is-derived.test.ts` doit rester vert (câblage dérivé). Un commit par agent.

### Tâche 14 : `agent-capabilities.ts` dérivé

`AGENT_TOOLS` et `TOOL_EFFECTS` sont calculés depuis les `AgentSpec`/`ToolSpec` enregistrés, plus
écrits à la main (l'effet vit dans le tool, une seule source). Test : un outil ajouté à un agent
apparaît dans `AGENT_TOOLS` sans autre édition.

---

## Phase D — shared, modèles, cliquet

### Tâche 15 : `RequestContext` → `RequestScope` dans `shared/`

`slack-request-context.ts` n'importe plus `@mastra/core/request-context` : il manipule
`RequestScope`. L'adaptateur fournit l'implémentation (un `RequestContext` Mastra convient
structurellement). `request-context-guard` et son test sur le préfixe `slack` restent inchangés.

### Tâche 16 : port `ModelChain`

`src/shared/agent-runtime/model-chain.ts` : classification d'erreur
(`rate_limited_short | quota | auth | invalid_request | stream_error`), disjoncteurs 10 min / 5 min,
capacités par maillon. `model-fallback.ts` et `model-health.ts` migrent sous
`src/infrastructure/agent-runtimes/mastra/` (ils portent `ModelWithRetries`). L'ordre de la chaîne
reste dans `resolveModelIds` (source unique). Tests existants inchangés.

### Tâche 17 : le cliquet

`tests/unit/quality/no-framework-outside-adapter.test.ts` : `@mastra/*` interdit hors de
`src/infrastructure/agent-runtimes/mastra/` et `src/mastra/index.ts`, avec la liste de dette
nommée recalculée à ce stade ; un second test fait rougir toute entrée dont l'arête a disparu.
Objectif de sortie : dette vide, sauf `api-auth.ts` (`MastraAuthConfig`, serveur HTTP Mastra),
nommée et justifiée dans `docs/architecture.md`.

---

## Phase E — Fiabilité et suite

### Tâche 18 (A8) : une seule reprise par action, disjoncteur par outil
`withRetry(spec, policy)` décorateur pour les E/S non-LLM (Slack, SMTP) : back-off exponentiel avec
jitter, un seul niveau (désactiver les reprises du client Slack pour ces appels), disjoncteur par
outil (N échecs consécutifs → ouvert pendant une durée). Constantes nommées, tests à horloge
simulée.

### Tâche 19 (A9) : vérifier avant de réessayer
Contrat `VerifiableWrite` : une écriture déclare comment relire son état (clé d'idempotence ou
ligne). `withRetry` appelle `verify()` avant tout rejeu après timeout ; si l'effet est déjà
présent, il le rend sans rejouer. Tests : timeout puis effet présent → aucun second envoi.

### Tâche 20 (A10) : `cancelReminder`
Outil `write-internal`, cible résolue CÔTÉ SERVEUR (le rappel en attente du demandeur, jamais un
UUID donné par le modèle ; règle R9). Réutilise `shared/cancel-reminder*.ts` si leur contrat
convient. Ajout à `notificationAgent` : mesurer le coût en tokens (`kisso-token-budget`), refuser si
le bloc dépasse son plafond.

### Tâche 21 (A1) : évaluation de sélection d'outil
Jeu de phrases → (outil attendu, arguments clés) sous `evals/tool-selection/`, exécuté contre
`AgentRunner` (donc contre tout adaptateur), jeu dev et holdout séparés (ne JAMAIS corriger un
prompt d'après le holdout). Commande `npm run eval:tools`. Les échecs sont écrits en transcription.

### Tâche 22 : `resume` et confirmation d'entretien (décision 12)
Implémenter `MastraRunner.resume` seulement si la preuve A4 réussit ; sinon `capabilities.resume =
false` et la confirmation « oui / non » reste. Dans tous les cas : `FakeRunner.resume` est testé, et
le schéma de protocole Zod `run` / `resume` / `classify` est défini dans
`src/shared/agent-runtime/protocol.ts` (décision 9), sans service.

### Tâche 23 : `JobQueue` et `WorkflowRunner`
Ports `JobQueue` (publier, consommer, accuser réception, réessayer avec arrêt, date d'échéance) et
`WorkflowRunner` ; adaptateurs en mémoire (comportement actuel) et « fonction ordinaire » pour le
workflow d'onboarding ; le verdict `OnboardingOutcome` ne change pas. Adaptateur durable
(Postgres) : HORS de ce plan, soumis à un accord explicite.

---

## Auto-relecture

- Couverture de la spec : §4.1 (T1–T3), §4.2 (T8–T10), §4.3 (T8, T16), §4.4 (T17), §5 étapes 1–7
  (T1–T17, T23), §6 (T3, T9), §13.1 effets/approbation/bornes/plafond (T1, T2, T4), observabilité
  (T6), `JobQueue` (T23). Hors plan : axe 2 canaux, Postgres, `organization_id`.
- Types : `ToolEffect` à trois valeurs partout dès T1 ; `AgentRun.toolCalls: null` ≠ `[]`.
- Risque principal : T10 (comportement du handler). Parade : tests du handler inchangés.
