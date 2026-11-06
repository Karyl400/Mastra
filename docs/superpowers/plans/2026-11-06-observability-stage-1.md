# Observabilité — étape 1 : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Servir `/observability`, une page qui affiche 16 signaux (service, fraîcheur, santé,
idempotence). Chaque signal porte une question, un seuil justifié et une action, et tout est calculé à
partir de `audit_logs`.

**Architecture:** On enrichit les lignes d'audit déjà écrites (`AGENT_RUN`) et on en ajoute trois
types (`SLACK_DEDUP`, `MODEL_HEALTH`, `REMINDERS_DISPATCH`). Une nouvelle feature `observability` lit
ces lignes sur 14 jours. Son domaine pur évalue les signaux, et une route sur le modèle de
`/dashboard` sert une coquille HTML vide, plus un JSON protégé par `DASHBOARD_TOKEN`.

**Tech Stack:** TypeScript 6 strict, Mastra 1.57 (`registerApiRoute`), Drizzle + libSQL/Turso,
Vitest 4.

**Spec:** `docs/superpowers/specs/2026-11-06-observability-design.md`. Lire §3, §4 et §7 à §10
avant de commencer.

## Global Constraints

- **Aucun commentaire dans `src/`** : `tests/unit/quality/comments-live-in-docs.test.ts` rougit. Le
  *pourquoi* va dans `docs/conception/observability.md`, ancré sur la déclaration (Task 9).
- **Fonctions ≤ 100 lignes** (`function-length.test.ts`). Fichiers de `src/` ≤ 200 lignes.
- **ESLint `curly`** : accolades obligatoires sur tout `if`.
- Code et identifiants en anglais, textes affichés en français, tutoiement.
- **Aucun texte de message, prompt, adresse, nom ou identifiant Slack de personne** dans les
  nouvelles écritures ni dans le JSON servi (spec §7).
- Pas d'import `infrastructure` → `infrastructure` entre features (`architecture.test.ts`). Aucune
  réexportation.
- `DASHBOARD_TOKEN` : 503 s'il est absent, 401 sur un jeton faux (on réutilise `authorizeDashboard`).
- Après chaque tâche : `npm run typecheck && npx vitest run <fichiers touchés>`. En fin de plan :
  `npm run lint && npm run test:unit`.
- Commit par tâche, message en français, terminé par
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Aucun DDL** : `audit_logs` existe déjà avec un index sur `action` et sur `created_at`.

## Carte des fichiers

| Fichier | Rôle |
|---|---|
| `src/shared/llm/served-by.ts` (créé) | lit l'identifiant du modèle dans une réponse et le classe en `groq` / `google` / `mistral` / `unknown` |
| `src/shared/audit-actions.ts` (modifié) | trois actions de plus |
| `src/features/notification/infrastructure/providers/slack-progress.ts` (modifié) | `postedAt` : l'instant où le marqueur a été posté |
| `src/features/notification/infrastructure/handlers/agent-turn-timings.ts` (créé) | calcule `queueMs`, `firstSignalMs`, `modelMs` et `postMs` |
| `src/features/notification/infrastructure/handlers/handler-internals.ts` (modifié) | `AgentTurnState` gagne trois horodatages |
| `…/handlers/agent-pipeline.ts`, `agent-run-audit.ts`, `agent-turn-epilogue.ts`, `agent-run-logs.ts` (modifiés) | enrichissent `AGENT_RUN` |
| `…/handlers/event-dedup.ts` (modifié) | écrit `SLACK_DEDUP` |
| `src/api/reminders-dispatch-audit.ts` (créé) + `reminders-dispatch.route.ts` (modifié) | écrivent `MODEL_HEALTH` et `REMINDERS_DISPATCH` |
| `src/infrastructure/database/read-or-mark.ts` (créé, déplacé depuis dashboard) | une requête en échec ne tue que ses propres signaux |
| `src/features/observability/domain/value-objects/signal.ts` | types |
| `src/features/observability/domain/services/signal-stats.ts` | percentile, histogramme, jugement |
| `src/features/observability/domain/ports/observability-facts.repository.ts` | faits lus et port |
| `src/features/observability/domain/services/signal-catalogue-service.ts` / `-ops.ts` / `signal-catalogue.ts` | les 16 fiches |
| `src/features/observability/domain/services/signal-readings-service.ts` / `-ops.ts` / `observability-snapshot.ts` | calcul des lectures |
| `src/features/observability/infrastructure/repositories/observability-fact-mappers.ts` / `drizzle-observability-facts.repository.ts` | lecture SQL |
| `src/api/observability.route.ts`, `observability-page.ts`, `.script.ts`, `.styles.ts` | routes et page |
| `src/mastra/index.ts` (modifié) | enregistrement des routes |
| `docs/conception/observability.md` (créé) | le pourquoi |

---

### Task 1 : lire quel modèle a répondu (`served-by`), vérifié contre un vrai modèle

**Files:**
- Create: `src/shared/llm/served-by.ts`
- Test: `tests/unit/shared/served-by.test.ts`

**Interfaces:**
- Produces: `readServedModelId(response: unknown): string | null`,
  `classifyServedModel(modelId: string | null, ids?: ResolvedModelIds): ServedLink | 'unknown'`,
  `type ServedLink = 'groq' | 'google' | 'mistral'`.

- [ ] **Step 1 : vérification réelle d'abord (un appel de modèle, rien n'est commité)**

Run :
```bash
cd /home/karyl/mastra && npx tsx --env-file=.env -e "
const { mastra } = await import('./src/mastra/index.ts');
const r = await mastra.getAgent('knowledgeAgent').generate('Réponds juste: ok');
console.log(JSON.stringify({ top: r.response?.modelId, last: r.steps?.at(-1)?.response?.modelId }));
process.exit(0);
"
```
Attendu : au moins un des deux champs vaut une chaîne, par exemple `"openai/gpt-oss-120b"`. **Si les deux
sont `undefined` : s'arrêter et le signaler.** Le reste de la tâche reste valable (`null` →
`'unknown'`), mais le signal `served_by_mix` ne mesurera rien, et il faut le dire avant de continuer.

- [ ] **Step 2 : écrire le test qui échoue**

```ts
import { describe, it, expect } from 'vitest';

import { classifyServedModel, readServedModelId } from '../../../src/shared/llm/served-by';
import { resolveModelIds } from '../../../src/shared/llm/model-fallback';

const ids = resolveModelIds({});

describe('readServedModelId', () => {
  it('lit response.modelId en priorité', () => {
    expect(readServedModelId({ response: { modelId: 'openai/gpt-oss-120b' } })).toBe(
      'openai/gpt-oss-120b',
    );
  });

  it('retombe sur la dernière étape', () => {
    expect(
      readServedModelId({ steps: [{ response: { modelId: 'x' } }, { response: { modelId: 'y' } }] }),
    ).toBe('y');
  });

  it('rend null plutôt que deviner', () => {
    expect(readServedModelId({})).toBeNull();
    expect(readServedModelId(null)).toBeNull();
    expect(readServedModelId({ response: { modelId: '  ' } })).toBeNull();
  });
});

describe('classifyServedModel', () => {
  it('reconnaît chaque maillon de la chaîne', () => {
    expect(classifyServedModel('openai/gpt-oss-120b', ids)).toBe('groq');
    expect(classifyServedModel('gemini-3.5-flash', ids)).toBe('google');
    expect(classifyServedModel('models/gemini-3.5-flash-001', ids)).toBe('google');
    expect(classifyServedModel('ministral-8b-2512', ids)).toBe('mistral');
  });

  it('un identifiant inconnu ou absent vaut unknown', () => {
    expect(classifyServedModel('llama-3.3-70b-versatile', ids)).toBe('unknown');
    expect(classifyServedModel(null, ids)).toBe('unknown');
  });
});
```

- [ ] **Step 3 : vérifier l'échec**

Run : `npx vitest run tests/unit/shared/served-by.test.ts`
Attendu : FAIL, module introuvable.

- [ ] **Step 4 : implémenter**

```ts
import { resolveModelIds, type ResolvedModelIds } from './model-fallback';

export type ServedLink = 'groq' | 'google' | 'mistral';

function nonEmpty(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function readServedModelId(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return null;
  }
  const shaped = response as {
    response?: { modelId?: unknown };
    steps?: ReadonlyArray<{ response?: { modelId?: unknown } }>;
  };
  return nonEmpty(shaped.response?.modelId) ?? nonEmpty(shaped.steps?.at(-1)?.response?.modelId);
}

export function classifyServedModel(
  modelId: string | null,
  ids: ResolvedModelIds = resolveModelIds(),
): ServedLink | 'unknown' {
  if (!modelId) {
    return 'unknown';
  }
  const bare = modelId.replace(/^models\//, '');
  if (bare === ids.groq || modelId === ids.groqChainId) {
    return 'groq';
  }
  if (bare.startsWith(ids.gemini) || modelId === ids.googleChainId) {
    return 'google';
  }
  if (bare === ids.mistral || modelId === ids.mistralChainId) {
    return 'mistral';
  }
  return 'unknown';
}
```

- [ ] **Step 5 : vérifier que ça passe, puis commiter**

Run : `npx vitest run tests/unit/shared/served-by.test.ts && npm run typecheck`
```bash
git add src/shared/llm/served-by.ts tests/unit/shared/served-by.test.ts
git commit -m "feat(llm): lire et classer le maillon qui a servi une réponse (observabilité, étape 1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2 : enrichir `AGENT_RUN` (maillon servi, tokens de sortie, décomposition de la durée)

**Files:**
- Modify: `src/shared/audit-actions.ts`
- Modify: `src/features/notification/infrastructure/providers/slack-progress.ts`
- Modify: `src/features/notification/infrastructure/handlers/handler-internals.ts` (`AgentTurnState`)
- Create: `src/features/notification/infrastructure/handlers/agent-turn-timings.ts`
- Modify: `…/handlers/agent-run-logs.ts`, `agent-run-audit.ts`, `agent-turn-epilogue.ts`, `agent-pipeline.ts`
- Test: `tests/unit/notification/agent-run-observability.test.ts`

**Interfaces:**
- Consumes: `readServedModelId`, `classifyServedModel` (Task 1).
- Produces:
  - `AUDIT_ACTIONS.slackDedup = 'SLACK_DEDUP'`, `AUDIT_ACTIONS.modelHealth = 'MODEL_HEALTH'`,
    `AUDIT_ACTIONS.remindersDispatch = 'REMINDERS_DISPATCH'` ;
  - `ProgressHandle.postedAt?: Promise<number | undefined>` ;
  - `interface TurnTimings { queueMs: number | null; firstSignalMs: number | null; modelMs: number | null; postMs: number | null }` ;
  - `measureTurn(...)` ;
  - les détails d'`AGENT_RUN` gagnent `servedBy`, `servedLink`, `outputTokens`, `queueMs`,
    `firstSignalMs`, `modelMs` et `postMs`.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, it, expect } from 'vitest';

import { describeAgentRun } from '../../../src/features/notification/infrastructure/handlers/agent-run-audit';
import { measureTurn } from '../../../src/features/notification/infrastructure/handlers/agent-turn-timings';
import { startProgress } from '../../../src/features/notification/infrastructure/providers/slack-progress';
import { AUDIT_ACTIONS } from '../../../src/shared/audit-actions';

const base = {
  toolCalls: [],
  durationMs: 4000,
  steps: 1,
  inputTokens: 1500,
  unsupportedClaim: null,
  deliveryPromise: null,
  truncated: false,
  redacted: 0,
};

describe('AGENT_RUN porte de quoi observer le service', () => {
  it('écrit le maillon servi, classé, et les tokens de sortie', () => {
    const { details } = describeAgentRun({
      ...base,
      servedBy: 'openai/gpt-oss-120b',
      outputTokens: 120,
      timings: { queueMs: 300, firstSignalMs: 700, modelMs: 2500, postMs: 400 },
    });
    expect(details).toMatchObject({
      servedBy: 'openai/gpt-oss-120b',
      servedLink: 'groq',
      outputTokens: 120,
      queueMs: 300,
      firstSignalMs: 700,
      modelMs: 2500,
      postMs: 400,
    });
  });

  it('un maillon illisible est écrit unknown, jamais deviné', () => {
    const { details } = describeAgentRun({ ...base, servedBy: null });
    expect(details.servedLink).toBe('unknown');
    expect(details.queueMs).toBeNull();
  });

  it('les trois nouvelles actions existent', () => {
    expect(AUDIT_ACTIONS).toMatchObject({
      slackDedup: 'SLACK_DEDUP',
      modelHealth: 'MODEL_HEALTH',
      remindersDispatch: 'REMINDERS_DISPATCH',
    });
  });
});

describe('measureTurn', () => {
  it('découpe la durée en attente, premier signe, modèle et publication', async () => {
    const timings = await measureTurn({
      eventTs: '1000.000000',
      postedAt: Promise.resolve(1_000_900),
      state: { startedAt: 1_000_200, modelStartedAt: 1_001_000, modelEndedAt: 1_003_000, postStartedAt: 1_003_100 },
      now: 1_003_600,
    });
    expect(timings).toEqual({ queueMs: 200, firstSignalMs: 700, modelMs: 2000, postMs: 500 });
  });

  it('rend null sur une valeur absente ou négative (horloges décalées)', async () => {
    const timings = await measureTurn({
      eventTs: 'abc',
      postedAt: undefined,
      state: { startedAt: 10 },
      now: 20,
    });
    expect(timings).toEqual({ queueMs: null, firstSignalMs: null, modelMs: null, postMs: null });
  });
});

describe('startProgress.postedAt', () => {
  it('rend l’instant où le marqueur a été posté', async () => {
    const client = {
      chat: {
        postMessage: async () => ({ ts: '1.1' }),
        update: async () => ({}),
      },
    } as never;
    const handle = await startProgress(client, { channel: 'D1' });
    const at = await handle.postedAt;
    expect(typeof at).toBe('number');
  });

  it('rend undefined si le marqueur n’a pas pu être posté', async () => {
    const client = {
      chat: {
        postMessage: async () => {
          throw new Error('down');
        },
        update: async () => ({}),
      },
    } as never;
    const handle = await startProgress(client, { channel: 'D1' });
    expect(await handle.postedAt).toBeUndefined();
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/unit/notification/agent-run-observability.test.ts`
Attendu : FAIL (`measureTurn` introuvable, champs absents).

- [ ] **Step 3 : actions d'audit**

Dans `src/shared/audit-actions.ts`, l'objet devient :
```ts
export const AUDIT_ACTIONS = {
  rateLimited: 'RATE_LIMITED',
  authzDenied: 'AUTHZ_DENIED',
  slackMessage: 'SLACK_MESSAGE',
  agentRun: 'AGENT_RUN',
  slackDedup: 'SLACK_DEDUP',
  modelHealth: 'MODEL_HEALTH',
  remindersDispatch: 'REMINDERS_DISPATCH',
} as const;
```

- [ ] **Step 4 : `postedAt` dans `slack-progress.ts`**

Dans `ProgressHandle`, ajouter `readonly postedAt?: Promise<number | undefined>;`. Dans
`startProgress`, juste après la déclaration de `markerTs` :
```ts
  const postedAt: Promise<number | undefined> = markerTs.then((ts) => (ts ? Date.now() : undefined));
```
Ajouter `postedAt,` dans l'objet retourné, à côté de `resolve` et `fail`.

- [ ] **Step 5 : `AgentTurnState` et `agent-turn-timings.ts`**

Dans `handler-internals.ts`, `AgentTurnState` devient :
```ts
export interface AgentTurnState {
  phase: AgentTurnPhase;
  agentId: string;
  startedAt: number;
  modelStartedAt?: number;
  modelEndedAt?: number;
  postStartedAt?: number;
}
```

Créer `agent-turn-timings.ts` :
```ts
export interface TurnTimings {
  readonly queueMs: number | null;
  readonly firstSignalMs: number | null;
  readonly modelMs: number | null;
  readonly postMs: number | null;
}

function span(from: number | undefined, to: number | undefined): number | null {
  if (from === undefined || to === undefined) {
    return null;
  }
  const ms = Math.round(to - from);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export async function measureTurn(input: {
  eventTs: string | undefined;
  postedAt: Promise<number | undefined> | undefined;
  state: { startedAt: number; modelStartedAt?: number; modelEndedAt?: number; postStartedAt?: number };
  now: number;
}): Promise<TurnTimings> {
  const { state } = input;
  const eventMs = Number(input.eventTs) * 1000;
  const posted = input.postedAt ? await input.postedAt.catch(() => undefined) : undefined;
  return {
    queueMs: span(Number.isFinite(eventMs) ? eventMs : undefined, state.startedAt),
    firstSignalMs: span(state.startedAt, posted),
    modelMs: span(state.modelStartedAt, state.modelEndedAt),
    postMs: span(state.postStartedAt, input.now),
  };
}
```

- [ ] **Step 6 : `readOutputTokens` dans `agent-run-logs.ts`** (à côté de `readInputTokens`)

```ts
export function readOutputTokens(response: unknown): number | null {
  const usage = (response as { usage?: { outputTokens?: unknown } }).usage;
  return typeof usage?.outputTokens === 'number' ? usage.outputTokens : null;
}
```

- [ ] **Step 7 : `describeAgentRun` dans `agent-run-audit.ts`**

Ajouter les imports
`import { classifyServedModel } from '../../../../shared/llm/served-by';` et
`import type { TurnTimings } from './agent-turn-timings';`. Dans le paramètre de `describeAgentRun`,
ajouter `servedBy?: string | null; outputTokens?: number | null; timings?: TurnTimings;`. Dans
`details`, après `redacted: run.redacted,` :
```ts
      servedBy: run.servedBy ?? null,
      servedLink: classifyServedModel(run.servedBy ?? null),
      outputTokens: run.outputTokens ?? null,
      queueMs: run.timings?.queueMs ?? null,
      firstSignalMs: run.timings?.firstSignalMs ?? null,
      modelMs: run.timings?.modelMs ?? null,
      postMs: run.timings?.postMs ?? null,
```

- [ ] **Step 8 : `reportAgentTurn` dans `agent-turn-epilogue.ts`**

Ajouter `import type { TurnTimings } from './agent-turn-timings';`. Dans le type `run`, ajouter
`servedBy?: string | null; outputTokens?: number | null; timings?: TurnTimings;`. Dans l'appel à
`describeAgentRun({...})`, ajouter `servedBy: run.servedBy, outputTokens: run.outputTokens, timings: run.timings,`.

- [ ] **Step 9 : `agent-pipeline.ts`**

Imports à ajouter :
```ts
import { readServedModelId } from '../../../../shared/llm/served-by';
import { measureTurn } from './agent-turn-timings';
```
Ajouter `readOutputTokens` à l'import existant depuis `./agent-run-logs`.

Dans `runAgentTurn`, entourer l'appel au modèle :
```ts
  state.modelStartedAt = Date.now();
  const response = await agent.generate(
```
et juste après la parenthèse fermante de `agent.generate(...)` :
```ts
  state.modelEndedAt = Date.now();
```

Dans `publishAnswer`, juste avant `await progress.resolve(` :
```ts
  state.postStartedAt = Date.now();
```
et dans l'objet passé à `reportAgentTurn(self, {...})`, après `truncated: shape.truncated,` :
```ts
    servedBy: readServedModelId(response),
    outputTokens: readOutputTokens(response),
    timings: await measureTurn({
      eventTs: ctx.event.ts,
      postedAt: progress.postedAt,
      state,
      now: Date.now(),
    }),
```

- [ ] **Step 10 : vérifier**

Run :
```bash
npx vitest run tests/unit/notification/agent-run-observability.test.ts tests/unit/quality/function-length.test.ts tests/unit/quality/comments-live-in-docs.test.ts && npm run typecheck && npx vitest run tests/unit/handlers tests/unit/notification
```
Attendu : PASS. Si `function-length` rougit sur `publishAnswer`, sortir le bloc `reportAgentTurn(...)`
dans une fonction `reportServed(self, ctx, state, run, extras)` du même fichier.

- [ ] **Step 11 : commiter**

```bash
git add src/shared/audit-actions.ts src/features/notification tests/unit/notification/agent-run-observability.test.ts
git commit -m "feat(observabilité): AGENT_RUN porte le maillon servi, les tokens de sortie et la décomposition de la durée

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3 : `SLACK_DEDUP` sur doublon écarté et sur prise reprise

**Files:**
- Modify: `src/features/notification/infrastructure/handlers/event-dedup.ts`
- Test: `tests/unit/notification/dedup-audit.test.ts`

**Interfaces:**
- Consumes: `AUDIT_ACTIONS.slackDedup` (Task 2).
- Produces: les détails de `SLACK_DEDUP` valent
  `{ outcome: 'duplicate_local' | 'duplicate_shared' | 'reclaimed_local' | 'reclaimed_shared', retryNum: number | null }`.

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect, vi } from 'vitest';
import { LRUCache } from 'lru-cache';

import { claimEvent } from '../../../src/features/notification/infrastructure/handlers/event-dedup';
import type { SlackHandlerInternals } from '../../../src/features/notification/infrastructure/handlers/handler-internals';

function internals(repo: unknown = null) {
  const audit = vi.fn(async () => undefined);
  const self = {
    seenEvents: new LRUCache<string, { status: string; startedAt: number }>({ max: 100 }),
    inFlightGraceMs: 60_000,
    getDedupRepo: () => repo,
    audit,
  } as unknown as SlackHandlerInternals;
  return { self, audit };
}

describe('SLACK_DEDUP', () => {
  it('un premier passage n’écrit rien', async () => {
    const { self, audit } = internals();
    expect(await claimEvent(self, 'ts:C1:1', null)).toBe(true);
    expect(audit).not.toHaveBeenCalled();
  });

  it('un doublon local écrit duplicate_local avec le numéro de rejeu', async () => {
    const { self, audit } = internals();
    await claimEvent(self, 'ts:C1:1', null);
    expect(await claimEvent(self, 'ts:C1:1', '1')).toBe(false);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SLACK_DEDUP',
        details: { outcome: 'duplicate_local', retryNum: 1 },
      }),
    );
  });

  it('une prise refusée par une autre instance écrit duplicate_shared', async () => {
    const repo = { claim: async () => ({ granted: false, status: 'in-flight', ageMs: 5 }) };
    const { self, audit } = internals(repo);
    expect(await claimEvent(self, 'ts:C1:2', '2')).toBe(false);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ details: { outcome: 'duplicate_shared', retryNum: 2 } }),
    );
  });

  it('une prise reprise écrit reclaimed_shared', async () => {
    const repo = { claim: async () => ({ granted: true, reclaimed: true }) };
    const { self, audit } = internals(repo);
    expect(await claimEvent(self, 'ts:C1:3', null)).toBe(true);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ details: { outcome: 'reclaimed_shared', retryNum: null } }),
    );
  });

  it('aucune clé de contenu ni identifiant de personne dans la trace', async () => {
    const { self, audit } = internals();
    await claimEvent(self, 'ts:C1:4', null);
    await claimEvent(self, 'ts:C1:4', null);
    const entry = audit.mock.calls[0]![0] as { details: object; actorId: string };
    expect(Object.keys(entry.details).sort()).toEqual(['outcome', 'retryNum']);
    expect(entry.actorId).toBe('slack');
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/unit/notification/dedup-audit.test.ts`
Attendu : FAIL (aucun appel à `audit`).

- [ ] **Step 3 : implémenter dans `event-dedup.ts`**

Ajouter l'import `import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';` et :
```ts
type DedupOutcome = 'duplicate_local' | 'duplicate_shared' | 'reclaimed_local' | 'reclaimed_shared';

function auditDedup(
  self: SlackHandlerInternals,
  outcome: DedupOutcome,
  retryNum?: string | null,
): void {
  const parsed = retryNum === null || retryNum === undefined || retryNum === '' ? NaN : Number(retryNum);
  void self.audit({
    action: AUDIT_ACTIONS.slackDedup,
    actorId: 'slack',
    actorType: 'webhook',
    status: 'success',
    details: { outcome, retryNum: Number.isFinite(parsed) ? parsed : null },
  });
}
```
`claimLocally` rend désormais `'fresh' | 'duplicate' | 'reclaimed'` : `return false` devient
`return 'duplicate'`. La branche abandonnée garde son `logger.warn`, puis le code fait
`self.seenEvents.set(...)` et `return 'reclaimed'`. Le cas normal fait `set` puis `return 'fresh'`.
Pour distinguer les deux derniers cas, poser `const reclaimed = Boolean(existing);` avant le `set`.

Dans `claimEvent` :
```ts
  const local = claimLocally(self, key, retryNum);
  if (local === 'duplicate') {
    auditDedup(self, 'duplicate_local', retryNum);
    return false;
  }
  if (local === 'reclaimed') {
    auditDedup(self, 'reclaimed_local', retryNum);
  }
```
Dans la branche `if (!claim.granted)`, avant `return false;`, ajouter
`auditDedup(self, 'duplicate_shared', retryNum);`. Dans `if (claim.reclaimed)`, ajouter
`auditDedup(self, 'reclaimed_shared', retryNum);`.

- [ ] **Step 4 : vérifier, puis commiter**

Run : `npx vitest run tests/unit/notification/dedup-audit.test.ts tests/unit/handlers && npm run typecheck`
```bash
git add src/features/notification/infrastructure/handlers/event-dedup.ts tests/unit/notification/dedup-audit.test.ts
git commit -m "feat(observabilité): SLACK_DEDUP trace les doublons écartés et les prises reprises (leçon 06)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4 : le cron écrit `MODEL_HEALTH` et `REMINDERS_DISPATCH`

**Files:**
- Create: `src/api/reminders-dispatch-audit.ts`
- Modify: `src/api/reminders-dispatch.route.ts`
- Test: `tests/unit/api/reminders-dispatch-audit.test.ts`

**Interfaces:**
- Consumes: `LinkHealth` (`src/shared/llm/model-health.ts`), `DispatchReport`
  (`src/features/notification/application/services/dispatch-due-reminders.ts`), `AuditEntry` et
  `writeAuditLog` (`src/infrastructure/audit/audit-log.ts`).
- Produces:
  - `healthAuditEntry(links: readonly LinkHealth[]): AuditEntry`, avec pour détails
    `{ links: [{ id, ok, ms, error? }] }` ;
  - `dispatchAuditEntry(report: DispatchReport): AuditEntry`, avec pour détails
    `{ due, sent, failed, skipped, stale }`.

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect } from 'vitest';

import {
  dispatchAuditEntry,
  healthAuditEntry,
} from '../../../src/api/reminders-dispatch-audit';

describe('traces du cron', () => {
  it('MODEL_HEALTH : un statut par maillon, échec si un maillon est KO', () => {
    const entry = healthAuditEntry([
      { id: 'groq/x', ok: true, ms: 900 },
      { id: 'mistral/y', ok: false, ms: 15000, error: '429 quota' },
    ]);
    expect(entry).toMatchObject({
      action: 'MODEL_HEALTH',
      actorId: 'cron',
      actorType: 'system',
      status: 'failure',
      details: {
        links: [
          { id: 'groq/x', ok: true, ms: 900 },
          { id: 'mistral/y', ok: false, ms: 15000, error: '429 quota' },
        ],
      },
    });
  });

  it('MODEL_HEALTH tout vert : success', () => {
    expect(healthAuditEntry([{ id: 'groq/x', ok: true, ms: 1 }]).status).toBe('success');
  });

  it('REMINDERS_DISPATCH : les comptes seuls, pas les motifs', () => {
    const entry = dispatchAuditEntry({
      due: 3,
      sent: 2,
      failed: 1,
      skipped: 0,
      stale: 1,
      reasons: { recipient_not_found: 1 },
    });
    expect(entry).toMatchObject({
      action: 'REMINDERS_DISPATCH',
      status: 'failure',
      details: { due: 3, sent: 2, failed: 1, skipped: 0, stale: 1 },
    });
    expect(Object.keys(entry.details!)).not.toContain('reasons');
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/unit/api/reminders-dispatch-audit.test.ts`
Attendu : FAIL (module introuvable).

- [ ] **Step 3 : implémenter `src/api/reminders-dispatch-audit.ts`**

```ts
import type { AuditEntry } from '../infrastructure/audit/audit-log';
import type { DispatchReport } from '../features/notification/application/services/dispatch-due-reminders';
import type { LinkHealth } from '../shared/llm/model-health';
import { AUDIT_ACTIONS } from '../shared/audit-actions';

export function healthAuditEntry(links: readonly LinkHealth[]): AuditEntry {
  return {
    action: AUDIT_ACTIONS.modelHealth,
    actorId: 'cron',
    actorType: 'system',
    status: links.every((link) => link.ok) ? 'success' : 'failure',
    details: {
      links: links.map((link) => ({
        id: link.id,
        ok: link.ok,
        ms: link.ms,
        ...(link.error ? { error: link.error } : {}),
      })),
    },
  };
}

export function dispatchAuditEntry(report: DispatchReport): AuditEntry {
  return {
    action: AUDIT_ACTIONS.remindersDispatch,
    actorId: 'cron',
    actorType: 'system',
    status: report.failed > 0 ? 'failure' : 'success',
    details: {
      due: report.due,
      sent: report.sent,
      failed: report.failed,
      skipped: report.skipped,
      stale: report.stale,
    },
  };
}
```

- [ ] **Step 4 : brancher dans `reminders-dispatch.route.ts`**

Imports :
```ts
import { writeAuditLog } from '../infrastructure/audit/audit-log';
import { dispatchAuditEntry, healthAuditEntry } from './reminders-dispatch-audit';
```
Juste après la déclaration de `const models = probeModelChain().catch(...)` :
```ts
    const healthTrace = models.then((links) =>
      links ? writeAuditLog(healthAuditEntry(links)) : undefined,
    );
```
Dans le `try`, juste après `const report = await dispatchDueReminders({...});` :
```ts
      void writeAuditLog(dispatchAuditEntry(report));
```
Avant chacun des deux `return c.json(` du `try` et du `catch` qui suivent, ajouter
`await healthTrace;`. `writeAuditLog` ne lève jamais : il journalise en `warn` et rend la main.

- [ ] **Step 5 : vérifier, puis commiter**

Run : `npx vitest run tests/unit/api && npm run typecheck`
```bash
git add src/api/reminders-dispatch-audit.ts src/api/reminders-dispatch.route.ts tests/unit/api/reminders-dispatch-audit.test.ts
git commit -m "feat(observabilité): le cron trace la sonde des modèles et la remise des rappels

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5 : déplacer `readOrMark` hors de la feature `dashboard`

**Pourquoi :** la feature `observability` en a besoin, et `architecture.test.ts` interdit une
nouvelle arête `infrastructure` → `infrastructure` entre features.

**Files:**
- Create: `src/infrastructure/database/read-or-mark.ts`
- Modify: `src/features/dashboard/infrastructure/repositories/dashboard-fact-readers.ts` (retirer `readOrMark`)
- Modify: `src/features/dashboard/infrastructure/repositories/dashboard-fact-queries.ts` (import)
- Modify: `docs/conception/dashboard.md` → déplacer l'entrée **Avant `async function readOrMark<T>(`** vers `docs/conception/plateforme.md`

**Interfaces:**
- Produces: `readOrMark<T>(tables: readonly string[], unreadable: string[], run: () => Promise<T[]>): Promise<T[]>`, au nouvel emplacement.

- [ ] **Step 1 : créer `src/infrastructure/database/read-or-mark.ts`**

C'est le corps actuel, recopié à l'identique, sans le changer :
```ts
import { logger } from '../../shared/logger';

export async function readOrMark<T>(
  tables: readonly string[],
  unreadable: string[],
  run: () => Promise<T[]>,
): Promise<T[]> {
  try {
    return await run();
  } catch (error) {
    for (const table of tables) {
      if (!unreadable.includes(table)) {
        unreadable.push(table);
      }
    }
    logger.warn('Métrique indisponible — lecture impossible', { tables, error });
    return [];
  }
}
```

- [ ] **Step 2 : retirer `readOrMark` de `dashboard-fact-readers.ts` et mettre à jour l'import**

Dans `dashboard-fact-queries.ts`, remplacer `import { readOrMark } from './dashboard-fact-readers';`
par `import { readOrMark } from '../../../../infrastructure/database/read-or-mark';`. Vérifier qu'il
ne reste aucun usage : `grep -rn "readOrMark" src tests`. Si `logger` n'est plus utilisé dans
`dashboard-fact-readers.ts`, retirer son import.

- [ ] **Step 3 : déplacer l'entrée de documentation**

Couper dans `docs/conception/dashboard.md` le bloc qui commence par
``**Avant `async function readOrMark<T>(`**`` et va jusqu'avant l'entrée suivante (`**Avant` ou
`---`). Le coller dans `docs/conception/plateforme.md`, juste avant `## \`mastra/index.ts\``, sous
le nouveau titre `## \`infrastructure/database/read-or-mark.ts\``. Garder le sous-titre de fichier
au même format que dans `dashboard.md`. Ajouter une ligne en tête de l'entrée : « Déplacée le
2026-11-06 : partagée par `dashboard` et `observability`. »

- [ ] **Step 4 : vérifier, puis commiter**

Run :
```bash
npm run typecheck && npx vitest run tests/unit/dashboard tests/unit/quality
```
Attendu : PASS (dont `design-docs-anchor-real-code` et `architecture`).
```bash
git add src/infrastructure/database/read-or-mark.ts src/features/dashboard docs/conception/dashboard.md docs/conception/plateforme.md
git commit -m "refactor: readOrMark quitte la feature dashboard pour être partagé avec observability

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6 : domaine — types de signal et statistiques pures

**Files:**
- Create: `src/features/observability/domain/value-objects/signal.ts`
- Create: `src/features/observability/domain/services/signal-stats.ts`
- Test: `tests/unit/observability/signal-stats.test.ts`

**Interfaces:**
- Produces (types exacts) :
```ts
export type SignalLayer = 'service' | 'freshness' | 'health' | 'idempotence';
export type SignalState = 'ok' | 'warn' | 'critical' | 'insufficient_sample' | 'no_data_yet' | 'not_measured';
export type SignalUnit = 'ms' | 'percent' | 'count' | 'per_day' | 'hours' | 'ratio' | 'text';
export interface SignalThresholds {
  readonly warn: number;
  readonly critical?: number;
  readonly direction: 'above' | 'below';
  readonly justification: string;
}
export interface SignalDefinition {
  readonly id: string;
  readonly layer: SignalLayer;
  readonly label: string;
  readonly question: string;
  readonly owner: 'manager' | 'developer';
  readonly frequency: 'per_message' | 'daily' | 'per_run';
  readonly window: '24h' | '7d' | '14d';
  readonly unit: SignalUnit;
  readonly minSample: number;
  readonly thresholds: SignalThresholds | null;
  readonly persistence: number;
  readonly action: string;
  readonly source: { readonly from: readonly string[] } | { readonly notMeasured: string };
}
export interface SeriesPoint { readonly day: string; readonly value: number | null; readonly n: number }
export interface SignalReading {
  readonly id: string;
  readonly state: SignalState;
  readonly value: number | string | null;
  readonly n: number;
  readonly detail?: Readonly<Record<string, number | string | null>>;
  readonly histogram?: readonly { readonly le: number | null; readonly count: number }[];
  readonly series?: readonly SeriesPoint[];
}
```
- Produces (fonctions) :
  - `percentile(values: readonly number[], p: number): number | null` ;
  - `histogram(values: readonly number[], bounds: readonly number[]): { le: number | null; count: number }[]` ;
  - `judge(value: number | null, n: number, def: Pick<SignalDefinition, 'minSample' | 'thresholds'>): SignalState` ;
  - `LATENCY_BOUNDS_MS = [2000, 5000, 10000, 15000, 25000] as const`.

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect } from 'vitest';

import {
  histogram,
  judge,
  LATENCY_BOUNDS_MS,
  percentile,
} from '../../../src/features/observability/domain/services/signal-stats';

describe('percentile — sur les événements individuels (leçon 03 §3.4)', () => {
  it('méthode du rang le plus proche', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(values, 50)).toBe(5);
    expect(percentile(values, 95)).toBe(10);
    expect(percentile(values, 99)).toBe(10);
  });

  it('une moyenne de 100 peut cacher une queue à 5000', () => {
    const values = [...Array(99).fill(50), 5000];
    expect(percentile(values, 50)).toBe(50);
    expect(percentile(values, 99)).toBe(50);
    expect(percentile(values, 100)).toBe(5000);
  });

  it('vide → null, jamais zéro', () => {
    expect(percentile([], 95)).toBeNull();
  });
});

describe('histogram', () => {
  it('compte par borne, la dernière classe est ouverte', () => {
    expect(histogram([1000, 3000, 30000], LATENCY_BOUNDS_MS)).toEqual([
      { le: 2000, count: 1 },
      { le: 5000, count: 1 },
      { le: 10000, count: 0 },
      { le: 15000, count: 0 },
      { le: 25000, count: 0 },
      { le: null, count: 1 },
    ]);
  });
});

describe('judge', () => {
  const def = {
    minSample: 20,
    thresholds: { warn: 15000, critical: 25000, direction: 'above' as const, justification: 'x' },
  };

  it('sous l’échantillon minimal : gris, jamais vert', () => {
    expect(judge(1000, 4, def)).toBe('insufficient_sample');
  });

  it('aucune valeur : rien encore', () => {
    expect(judge(null, 0, def)).toBe('no_data_yet');
  });

  it('seuils au-dessus', () => {
    expect(judge(10000, 30, def)).toBe('ok');
    expect(judge(16000, 30, def)).toBe('warn');
    expect(judge(26000, 30, def)).toBe('critical');
  });

  it('seuils en dessous', () => {
    const below = { minSample: 0, thresholds: { warn: 3, critical: 2, direction: 'below' as const, justification: 'x' } };
    expect(judge(3, 1, below)).toBe('ok');
    expect(judge(2.5, 1, below)).toBe('warn');
    expect(judge(1, 1, below)).toBe('critical');
  });

  it('sans seuil : ok dès qu’il y a une valeur', () => {
    expect(judge(5, 1, { minSample: 0, thresholds: null })).toBe('ok');
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/unit/observability/signal-stats.test.ts`
Attendu : FAIL.

- [ ] **Step 3 : implémenter**

`signal.ts` contient exactement les types listés dans **Interfaces**.

`signal-stats.ts` :
```ts
import type { SignalDefinition, SignalState } from '../value-objects/signal';

export const LATENCY_BOUNDS_MS = [2000, 5000, 10000, 15000, 25000] as const;

export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))]!;
}

export function histogram(
  values: readonly number[],
  bounds: readonly number[],
): { le: number | null; count: number }[] {
  const buckets: { le: number | null; count: number }[] = [
    ...bounds.map((le) => ({ le, count: 0 })),
    { le: null, count: 0 },
  ];
  for (const value of values) {
    const index = bounds.findIndex((le) => value <= le);
    buckets[index === -1 ? bounds.length : index]!.count += 1;
  }
  return buckets;
}

function crosses(value: number, limit: number, direction: 'above' | 'below'): boolean {
  return direction === 'above' ? value > limit : value < limit;
}

export function judge(
  value: number | null,
  n: number,
  def: Pick<SignalDefinition, 'minSample' | 'thresholds'>,
): SignalState {
  if (value === null) {
    return 'no_data_yet';
  }
  if (n < def.minSample) {
    return 'insufficient_sample';
  }
  const t = def.thresholds;
  if (!t) {
    return 'ok';
  }
  if (t.critical !== undefined && crosses(value, t.critical, t.direction)) {
    return 'critical';
  }
  return crosses(value, t.warn, t.direction) ? 'warn' : 'ok';
}
```

- [ ] **Step 4 : vérifier, puis commiter**

Run : `npx vitest run tests/unit/observability/signal-stats.test.ts tests/unit/quality/architecture.test.ts && npm run typecheck`
```bash
git add src/features/observability tests/unit/observability/signal-stats.test.ts
git commit -m "feat(observabilité): modèle de signal et statistiques pures (percentiles, histogramme, seuils)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7 : domaine — faits, catalogue des 16 signaux et calcul des lectures

**Files:**
- Create: `src/features/observability/domain/ports/observability-facts.repository.ts`
- Create: `src/features/observability/domain/services/signal-catalogue-service.ts`
- Create: `src/features/observability/domain/services/signal-catalogue-ops.ts`
- Create: `src/features/observability/domain/services/signal-catalogue.ts`
- Create: `src/features/observability/domain/services/signal-readings-service.ts`
- Create: `src/features/observability/domain/services/signal-readings-ops.ts`
- Create: `src/features/observability/domain/services/observability-snapshot.ts`
- Test: `tests/unit/observability/signal-catalogue.test.ts`, `tests/unit/observability/observability-snapshot.test.ts`

**Interfaces:**
- Consumes: Task 6.
- Produces:
```ts
export const OBSERVABILITY_WINDOW_DAYS = 14;
export type ServedLinkFact = 'groq' | 'google' | 'mistral' | 'unknown' | null;
export interface RunFact {
  readonly at: number; readonly status: string; readonly durationMs: number | null;
  readonly queueMs: number | null; readonly firstSignalMs: number | null;
  readonly modelMs: number | null; readonly postMs: number | null;
  readonly servedLink: ServedLinkFact;
}
export type DedupOutcome = 'duplicate_local' | 'duplicate_shared' | 'reclaimed_local' | 'reclaimed_shared';
export interface DedupFact { readonly at: number; readonly outcome: DedupOutcome; readonly retryNum: number | null }
export interface HealthFact { readonly at: number; readonly links: readonly { id: string; ok: boolean; ms: number; error?: string }[] }
export interface DispatchFact { readonly at: number; readonly due: number; readonly sent: number; readonly failed: number; readonly skipped: number; readonly stale: number }
export interface ObservabilityFacts {
  readonly runs: readonly RunFact[];
  readonly rateLimitedAt: readonly number[];
  readonly dedup: readonly DedupFact[];
  readonly health: readonly HealthFact[];
  readonly dispatch: readonly DispatchFact[];
  readonly strandedReminders: number | null;
  readonly lastSlackEventAt: number | null;
  readonly unreadableTables: readonly string[];
  readonly unreadableDetails: number;
}
export interface ObservabilityFactsRepository { readFacts(now: Date): Promise<ObservabilityFacts> }
export const SIGNAL_CATALOGUE: readonly SignalDefinition[];
export function buildObservabilitySnapshot(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null },
): { signals: { definition: SignalDefinition; reading: SignalReading }[]; traced: number; unreadableDetails: number };
```

- [ ] **Step 1 : écrire le test du catalogue (il échoue)**

```ts
import { describe, it, expect } from 'vitest';

import { SIGNAL_CATALOGUE } from '../../../src/features/observability/domain/services/signal-catalogue';

describe('catalogue — chaque signal est une fiche complète (leçon 05 §5)', () => {
  it('contient les 16 signaux de l’étape 1, sans doublon', () => {
    const ids = SIGNAL_CATALOGUE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(
      [
        'first_signal', 'last_cron', 'last_slack_event', 'latency_breakdown', 'latency_e2e',
        'model_health', 'deployment_commit', 'reclaimed_claims', 'reminders', 'residual_risk',
        'run_failure_rate', 'saturation', 'served_by_mix', 'served_by_unknown',
        'slack_retries_vs_duplicates', 'throughput',
      ].sort(),
    );
  });

  it.each(SIGNAL_CATALOGUE.map((s) => [s.id, s] as const))('%s : question, action, propriétaire', (_id, s) => {
    expect(s.question.length).toBeGreaterThan(10);
    expect(s.action.length).toBeGreaterThan(0);
    expect(['manager', 'developer']).toContain(s.owner);
    expect(s.minSample).toBeGreaterThanOrEqual(0);
    expect(s.persistence).toBeGreaterThanOrEqual(1);
  });

  it('tout seuil porte une justification', () => {
    for (const s of SIGNAL_CATALOGUE) {
      if (s.thresholds) {
        expect(s.thresholds.justification.length, s.id).toBeGreaterThan(15);
      }
    }
  });
});
```

- [ ] **Step 2 : écrire le test du calcul (il échoue)**

```ts
import { describe, it, expect } from 'vitest';

import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import type { ObservabilityFacts, RunFact } from '../../../src/features/observability/domain/ports/observability-facts.repository';

const NOW = Date.UTC(2026, 10, 6, 12);
const HOUR = 3_600_000;

function run(over: Partial<RunFact> = {}): RunFact {
  return {
    at: NOW - HOUR, status: 'success', durationMs: 4000, queueMs: 200,
    firstSignalMs: 600, modelMs: 3000, postMs: 300, servedLink: 'groq', ...over,
  };
}

const EMPTY: ObservabilityFacts = {
  runs: [], rateLimitedAt: [], dedup: [], health: [], dispatch: [],
  strandedReminders: 0, lastSlackEventAt: null, unreadableTables: [], unreadableDetails: 0,
};

function reading(facts: ObservabilityFacts, id: string, commit: string | null = null) {
  const snap = buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: commit });
  return snap.signals.find((s) => s.definition.id === id)!.reading;
}

describe('buildObservabilitySnapshot', () => {
  it('base vide : rien encore, jamais zéro vert', () => {
    expect(reading(EMPTY, 'latency_e2e').state).toBe('no_data_yet');
    expect(reading(EMPTY, 'model_health').state).toBe('no_data_yet');
    expect(reading(EMPTY, 'last_cron').state).toBe('no_data_yet');
  });

  it('p95 sur 4 runs : échantillon insuffisant', () => {
    const r = reading({ ...EMPTY, runs: [run(), run(), run(), run()] }, 'latency_e2e');
    expect(r.state).toBe('insufficient_sample');
    expect(r.n).toBe(4);
  });

  it('p95 au-dessus de 25 s sur 20 runs : critique, avec histogramme', () => {
    const runs = [...Array(18).fill(0).map(() => run()), run({ durationMs: 30000 }), run({ durationMs: 31000 })];
    const r = reading({ ...EMPTY, runs }, 'latency_e2e');
    expect(r.state).toBe('critical');
    expect(r.histogram?.at(-1)?.count).toBe(2);
  });

  it('Mistral au-dessus de 20 % : critique', () => {
    const runs = [...Array(15).fill(0).map(() => run()), ...Array(5).fill(0).map(() => run({ servedLink: 'mistral' }))];
    expect(reading({ ...EMPTY, runs }, 'served_by_mix').state).toBe('critical');
  });

  it('les lignes sans servedLink (anciennes) ne comptent pas comme inconnues', () => {
    const runs = [...Array(10).fill(0).map(() => run({ servedLink: null })), run({ servedLink: 'unknown' })];
    const r = reading({ ...EMPTY, runs }, 'served_by_unknown');
    expect(r.n).toBe(1);
  });

  it('un maillon KO à la dernière sonde : attention ; deux : critique', () => {
    const health = (oks: boolean[]) => [{ at: NOW - HOUR, links: oks.map((ok, i) => ({ id: `m${i}`, ok, ms: 1 })) }];
    expect(reading({ ...EMPTY, health: health([true, true, false]) }, 'model_health').state).toBe('warn');
    expect(reading({ ...EMPTY, health: health([true, false, false]) }, 'model_health').state).toBe('critical');
  });

  it('cron vieux de 30 h : attention', () => {
    const dispatch = [{ at: NOW - 30 * HOUR, due: 0, sent: 0, failed: 0, skipped: 0, stale: 0 }];
    expect(reading({ ...EMPTY, dispatch }, 'last_cron').state).toBe('warn');
  });

  it('rappel bloqué : critique', () => {
    expect(reading({ ...EMPTY, strandedReminders: 1 }, 'reminders').state).toBe('critical');
  });

  it('commit déployé absent : non mesuré', () => {
    expect(reading(EMPTY, 'deployment_commit').state).toBe('not_measured');
    expect(reading(EMPTY, 'deployment_commit', 'abc1234def').value).toBe('abc1234');
  });

  it('risque résiduel : toujours nommé', () => {
    expect(reading(EMPTY, 'residual_risk').state).toBe('warn');
  });

  it('aucune clé de contenu dans le JSON produit (spec §7)', () => {
    const snap = buildObservabilitySnapshot({ ...EMPTY, runs: [run()] }, { now: NOW, deploymentCommit: null });
    const json = JSON.stringify(snap);
    for (const key of ['"text"', '"content"', '"body"', '"email"', '"user"', '"prompt"']) {
      expect(json).not.toContain(key);
    }
  });
});
```

- [ ] **Step 3 : vérifier l'échec**

Run : `npx vitest run tests/unit/observability`
Attendu : FAIL.

- [ ] **Step 4 : le port** — `observability-facts.repository.ts` contient exactement les déclarations
listées dans **Interfaces**, sauf `SIGNAL_CATALOGUE` et `buildObservabilitySnapshot`.

- [ ] **Step 5 : le catalogue, partie service** — `signal-catalogue-service.ts`

```ts
import type { SignalDefinition } from '../value-objects/signal';

const RUNS = ["audit_logs (action='AGENT_RUN')"];

export const SERVICE_SIGNALS: readonly SignalDefinition[] = [
  {
    id: 'latency_e2e', layer: 'service', label: 'Temps de réponse (p95)',
    question: 'Combien de temps attend-on une réponse, y compris dans les cas lents ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'ms', minSample: 20,
    thresholds: { warn: 15_000, critical: 25_000, direction: 'above',
      justification: 'Mesuré : 2 à 17 s en nominal, 21 s avec le back-off du dernier recours.' },
    persistence: 1, action: 'Ouvrir les runs lents : regarder le maillon servi et le nombre d’étapes.',
    source: { from: RUNS },
  },
  {
    id: 'latency_breakdown', layer: 'service', label: 'Où passe le temps (p50)',
    question: 'Le temps est-il perdu en attente, dans le modèle ou à la publication ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'ms', minSample: 20,
    thresholds: null, persistence: 1, action: 'Diagnostic : attaquer la plus grosse part.',
    source: { from: RUNS },
  },
  {
    id: 'first_signal', layer: 'service', label: 'Premier signe visible (p95)',
    question: 'Combien de temps avant que la personne voie « je regarde ça » ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'ms', minSample: 20,
    thresholds: { warn: 3_000, critical: 6_000, direction: 'above',
      justification: 'Au-delà, le bot paraît muet — constat du 2026-08-11 qui a motivé le marqueur.' },
    persistence: 1, action: 'Vérifier le portier d’ACK et les démarrages à froid.',
    source: { from: RUNS },
  },
  {
    id: 'run_failure_rate', layer: 'service', label: 'Exécutions en échec',
    question: 'Quelle part des messages confiés à un agent échoue ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'percent', minSample: 20,
    thresholds: { warn: 5, critical: 15, direction: 'above',
      justification: 'Un échec sur vingt est visible pour 7 personnes en une semaine.' },
    persistence: 1, action: 'Lire l’erreur du run : quota (réessayer) ou défaut (corriger).',
    source: { from: RUNS },
  },
  {
    id: 'throughput', layer: 'service', label: 'Messages servis (24 h)',
    question: 'Combien de messages ont été servis par un agent sur 24 h ?',
    owner: 'manager', frequency: 'daily', window: '24h', unit: 'count', minSample: 0,
    thresholds: null, persistence: 1, action: 'Contexte : à lire avec la saturation.',
    source: { from: RUNS },
  },
  {
    id: 'served_by_mix', layer: 'service', label: 'Modèle qui a répondu',
    question: 'Le modèle principal sert-il l’essentiel des réponses ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'percent', minSample: 10,
    thresholds: { warn: 30, direction: 'above',
      justification: 'Repli > 30 % : Groq fatigue. Mistral > 20 % passe en critique (règle codée à part).' },
    persistence: 1, action: 'Sonder Groq : modèle retiré du compte ? quota du jour ?',
    source: { from: RUNS },
  },
  {
    id: 'saturation', layer: 'service', label: 'Refus de débit (par jour)',
    question: 'Combien de messages sont refusés par la rafale ou le quota ?',
    owner: 'manager', frequency: 'daily', window: '7d', unit: 'per_day', minSample: 0,
    thresholds: { warn: 5, critical: 20, direction: 'above',
      justification: 'Au-delà de 5 refus par jour, quelqu’un est bloqué chaque jour ouvré.' },
    persistence: 1, action: 'Relever le plafond, ou passer un fournisseur en palier payant.',
    source: { from: ["audit_logs (action='RATE_LIMITED')"] },
  },
  {
    id: 'served_by_unknown', layer: 'service', label: 'Maillon illisible',
    question: 'L’instrumentation sait-elle encore quel modèle a répondu ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'percent', minSample: 10,
    thresholds: { warn: 10, critical: 30, direction: 'above',
      justification: 'Au-delà de 10 %, la répartition par modèle ne veut plus rien dire.' },
    persistence: 1, action: 'Vérifier `readServedModelId` contre une vraie réponse.',
    source: { from: RUNS },
  },
];
```

- [ ] **Step 6 : le catalogue, partie exploitation** — `signal-catalogue-ops.ts`

```ts
import type { SignalDefinition } from '../value-objects/signal';

const DEDUP = ["audit_logs (action='SLACK_DEDUP')"];

export const OPS_SIGNALS: readonly SignalDefinition[] = [
  {
    id: 'last_slack_event', layer: 'freshness', label: 'Dernier événement Slack',
    question: 'Slack nous envoie-t-il encore des messages ?',
    owner: 'developer', frequency: 'per_message', window: '14d', unit: 'hours', minSample: 0,
    thresholds: { warn: 48, critical: 168, direction: 'above',
      justification: '7 personnes : deux jours de silence sont possibles, une semaine ne l’est pas.' },
    persistence: 1, action: 'Vérifier les abonnements et l’installation de l’app (cf. 2026-08-08).',
    source: { from: ["audit_logs (SLACK_MESSAGE, AGENT_RUN, RATE_LIMITED)"] },
  },
  {
    id: 'last_cron', layer: 'freshness', label: 'Dernier passage du cron',
    question: 'Le cron de 6 h a-t-il tourné ?',
    owner: 'developer', frequency: 'daily', window: '14d', unit: 'hours', minSample: 0,
    thresholds: { warn: 26, critical: 50, direction: 'above',
      justification: 'Une exécution par jour, garantie à ±59 min sur le plan Hobby.' },
    persistence: 1, action: 'Vérifier `vercel.json` et `CRON_SECRET`.',
    source: { from: ["audit_logs (MODEL_HEALTH, REMINDERS_DISPATCH)"] },
  },
  {
    id: 'deployment_commit', layer: 'freshness', label: 'Commit déployé',
    question: 'Quel code tourne en production ?',
    owner: 'developer', frequency: 'per_run', window: '24h', unit: 'text', minSample: 0,
    thresholds: null, persistence: 1,
    action: 'Comparer à `git log -1` ; l’écart chiffré vient à l’étape 3.',
    source: { from: ['VERCEL_GIT_COMMIT_SHA'] },
  },
  {
    id: 'model_health', layer: 'health', label: 'Sonde des modèles',
    question: 'Les trois maillons savent-ils encore appeler un outil ?',
    owner: 'developer', frequency: 'daily', window: '14d', unit: 'ratio', minSample: 0,
    thresholds: { warn: 0, critical: 1, direction: 'above',
      justification: 'Un maillon mort réduit la chaîne ; deux la rendent fragile (cf. 2026-11-05).' },
    persistence: 1, action: 'Changer de modèle ou de clé ; relire l’erreur du maillon.',
    source: { from: ["audit_logs (action='MODEL_HEALTH')"] },
  },
  {
    id: 'slack_retries_vs_duplicates', layer: 'idempotence', label: 'Rejeux et doublons Slack',
    question: 'Combien de rejeux Slack, et combien ont été écartés ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'count', minSample: 0,
    thresholds: null, persistence: 1, action: 'Si un doublon passe : relire `event-dedup.ts`.',
    source: { from: DEDUP },
  },
  {
    id: 'reclaimed_claims', layer: 'idempotence', label: 'Prises reprises',
    question: 'Combien d’événements ont été repris après une exécution tuée en vol ?',
    owner: 'developer', frequency: 'per_message', window: '7d', unit: 'count', minSample: 0,
    thresholds: { warn: 0, critical: 3, direction: 'above',
      justification: 'Une reprise signale une instance tuée en vol ; plusieurs, un problème de délai.' },
    persistence: 1, action: 'Lire les journaux : `maxDuration` atteint ? redéploiement ?',
    source: { from: DEDUP },
  },
  {
    id: 'reminders', layer: 'idempotence', label: 'Rappels bloqués',
    question: 'Un rappel est-il resté pris sans être ni remis ni rendu ?',
    owner: 'manager', frequency: 'daily', window: '24h', unit: 'count', minSample: 0,
    thresholds: { warn: 0, critical: 0, direction: 'above',
      justification: 'Même délai que STRANDED_CLAIM_MS (6 h) : au-delà, le rappel serait perdu.' },
    persistence: 1, action: 'Relancer le cron ; lire le statut `sending` en base.',
    source: { from: ["notifications (status='sending')", "audit_logs (action='REMINDERS_DISPATCH')"] },
  },
  {
    id: 'residual_risk', layer: 'idempotence', label: 'Effets qui peuvent se répéter',
    question: 'Quels effets ne sont pas encore protégés contre une double exécution ?',
    owner: 'developer', frequency: 'per_run', window: '24h', unit: 'text', minSample: 0,
    thresholds: null, persistence: 1, action: 'Plan P2-3 : registre `tool_run_keys` en base.',
    source: { notMeasured: 'Risque connu, nommé par conception.' },
  },
];
```

`signal-catalogue.ts` :
```ts
import type { SignalDefinition } from '../value-objects/signal';
import { OPS_SIGNALS } from './signal-catalogue-ops';
import { SERVICE_SIGNALS } from './signal-catalogue-service';

export const SIGNAL_CATALOGUE: readonly SignalDefinition[] = [...SERVICE_SIGNALS, ...OPS_SIGNALS];
```

- [ ] **Step 7 : les lectures, partie service** — `signal-readings-service.ts`

```ts
import type { RunFact } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading, SeriesPoint } from '../value-objects/signal';
import { histogram, judge, LATENCY_BOUNDS_MS, percentile } from './signal-stats';

const DAY = 86_400_000;

type Def = (id: string) => SignalDefinition;

export function within(at: number, now: number, days: number): boolean {
  return at >= now - days * DAY && at <= now;
}

function numbers(runs: readonly RunFact[], pick: (r: RunFact) => number | null): number[] {
  return runs.map(pick).filter((v): v is number => v !== null);
}

function dailySeries(
  runs: readonly RunFact[],
  now: number,
  compute: (dayRuns: readonly RunFact[]) => number | null,
): SeriesPoint[] {
  return Array.from({ length: 14 }, (_, i) => {
    const end = now - (13 - i) * DAY;
    const dayRuns = runs.filter((r) => r.at > end - DAY && r.at <= end);
    return { day: new Date(end).toISOString().slice(0, 10), value: compute(dayRuns), n: dayRuns.length };
  });
}

function share(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part / total) * 1000) / 10;
}

export function serviceReadings(runsAll: readonly RunFact[], rateLimitedAt: readonly number[], now: number, def: Def): SignalReading[] {
  const runs = runsAll.filter((r) => within(r.at, now, 7));
  const durations = numbers(runs, (r) => r.durationMs);
  const p95 = percentile(durations, 95);
  const firsts = numbers(runs, (r) => r.firstSignalMs);
  const failures = runs.filter((r) => r.status !== 'success').length;
  const served = runs.filter((r) => r.servedLink !== null);
  const known = served.filter((r) => r.servedLink !== 'unknown');
  const mistral = share(known.filter((r) => r.servedLink === 'mistral').length, known.length);
  const fallback = share(known.filter((r) => r.servedLink !== 'groq').length, known.length);
  const mixState = mistral !== null && mistral > 20 && known.length >= def('served_by_mix').minSample
    ? 'critical' : judge(fallback, known.length, def('served_by_mix'));
  const lastDay = runsAll.filter((r) => within(r.at, now, 1)).length;
  const limited = rateLimitedAt.filter((at) => within(at, now, 7)).length;
  return [
    { id: 'latency_e2e', state: judge(p95, durations.length, def('latency_e2e')), value: p95, n: durations.length,
      detail: { p50: percentile(durations, 50), p99: percentile(durations, 99) },
      histogram: histogram(durations, LATENCY_BOUNDS_MS),
      series: dailySeries(runsAll, now, (d) => percentile(numbers(d, (r) => r.durationMs), 95)) },
    { id: 'latency_breakdown', state: judge(percentile(durations, 50), durations.length, def('latency_breakdown')),
      value: percentile(durations, 50), n: durations.length,
      detail: {
        queueMs: percentile(numbers(runs, (r) => r.queueMs), 50),
        firstSignalMs: percentile(firsts, 50),
        modelMs: percentile(numbers(runs, (r) => r.modelMs), 50),
        postMs: percentile(numbers(runs, (r) => r.postMs), 50),
      } },
    { id: 'first_signal', state: judge(percentile(firsts, 95), firsts.length, def('first_signal')),
      value: percentile(firsts, 95), n: firsts.length },
    { id: 'run_failure_rate', state: judge(share(failures, runs.length), runs.length, def('run_failure_rate')),
      value: share(failures, runs.length), n: runs.length,
      series: dailySeries(runsAll, now, (d) => share(d.filter((r) => r.status !== 'success').length, d.length)) },
    { id: 'throughput', state: lastDay === 0 ? 'no_data_yet' : 'ok', value: lastDay, n: lastDay,
      series: dailySeries(runsAll, now, (d) => d.length) },
    { id: 'served_by_mix', state: mixState, value: fallback, n: known.length,
      detail: { groq: share(known.filter((r) => r.servedLink === 'groq').length, known.length),
        google: share(known.filter((r) => r.servedLink === 'google').length, known.length), mistral } },
    { id: 'saturation', state: judge(Math.round((limited / 7) * 10) / 10, limited, def('saturation')),
      value: Math.round((limited / 7) * 10) / 10, n: limited },
    { id: 'served_by_unknown', state: judge(share(served.length - known.length, served.length), served.length, def('served_by_unknown')),
      value: share(served.length - known.length, served.length), n: served.length },
  ];
}
```
Si `function-length` rougit sur `serviceReadings`, sortir la construction des lectures de latence
dans `latencyReadings(runs, runsAll, now, def)`, dans le même fichier.

- [ ] **Step 8 : les lectures, partie exploitation** — `signal-readings-ops.ts`

```ts
import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import { judge } from './signal-stats';
import { within } from './signal-readings-service';

const HOUR = 3_600_000;

type Def = (id: string) => SignalDefinition;

function hoursSince(at: number | null, now: number): number | null {
  return at === null ? null : Math.round(((now - at) / HOUR) * 10) / 10;
}

function latest<T extends { at: number }>(items: readonly T[]): T | null {
  return items.reduce<T | null>((best, item) => (best === null || item.at > best.at ? item : best), null);
}

export function opsReadings(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null },
  def: Def,
): SignalReading[] {
  const { now } = context;
  const lastHealth = latest(facts.health);
  const cronAt = latest([...facts.health, ...facts.dispatch])?.at ?? null;
  const down = lastHealth ? lastHealth.links.filter((l) => !l.ok).length : null;
  const dedup = facts.dedup.filter((d) => within(d.at, now, 7));
  const count = (o: string) => dedup.filter((d) => d.outcome === o).length;
  const reclaimed = count('reclaimed_local') + count('reclaimed_shared');
  const lastDispatch = latest(facts.dispatch);
  const eventAge = hoursSince(facts.lastSlackEventAt, now);
  const cronAge = hoursSince(cronAt, now);
  return [
    { id: 'last_slack_event', state: judge(eventAge, 1, def('last_slack_event')), value: eventAge, n: eventAge === null ? 0 : 1 },
    { id: 'last_cron', state: judge(cronAge, 1, def('last_cron')), value: cronAge, n: cronAge === null ? 0 : 1 },
    { id: 'deployment_commit', state: context.deploymentCommit ? 'ok' : 'not_measured',
      value: context.deploymentCommit ? context.deploymentCommit.slice(0, 7) : null, n: context.deploymentCommit ? 1 : 0 },
    { id: 'model_health', state: judge(down, lastHealth ? 1 : 0, def('model_health')), value: down,
      n: lastHealth ? lastHealth.links.length : 0,
      detail: Object.fromEntries((lastHealth?.links ?? []).map((l) => [l.id, l.ok ? `ok ${l.ms} ms` : `KO ${l.error ?? ''}`.trim()])) },
    { id: 'slack_retries_vs_duplicates', state: 'ok', value: dedup.length, n: dedup.length,
      detail: { retriesSeen: dedup.filter((d) => d.retryNum !== null).length,
        duplicateLocal: count('duplicate_local'), duplicateShared: count('duplicate_shared') } },
    { id: 'reclaimed_claims', state: judge(reclaimed, 1, def('reclaimed_claims')), value: reclaimed, n: dedup.length },
    { id: 'reminders', state: facts.strandedReminders === null ? 'not_measured' : judge(facts.strandedReminders, 1, def('reminders')),
      value: facts.strandedReminders, n: lastDispatch ? 1 : 0,
      detail: lastDispatch ? { due: lastDispatch.due, sent: lastDispatch.sent, failed: lastDispatch.failed, stale: lastDispatch.stale } : undefined },
    { id: 'residual_risk', state: 'warn', value: 'generateDocument, sendNotification, scheduleReminder, updateOnboardingStatus, scheduleCandidateInterview', n: 5 },
  ];
}
```

À noter : `model_health` compte les maillons KO avec `warn: 0, critical: 1` (1 KO → attention, 2 → critique). Avec `thresholds.warn = 0` et `direction: 'above'`, une valeur de 1 déclenche
« attention ». Pour `reminders`, `critical: 0` fait passer toute valeur ≥ 1 en critique, conformément
à la spec.

- [ ] **Step 9 : l'assemblage** — `observability-snapshot.ts`

```ts
import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import { SIGNAL_CATALOGUE } from './signal-catalogue';
import { opsReadings } from './signal-readings-ops';
import { serviceReadings } from './signal-readings-service';

function lookup(id: string): SignalDefinition {
  const found = SIGNAL_CATALOGUE.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Signal inconnu du catalogue : ${id}`);
  }
  return found;
}

export function buildObservabilitySnapshot(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null },
): {
  signals: { definition: SignalDefinition; reading: SignalReading }[];
  traced: number;
  unreadableDetails: number;
} {
  const readings = [
    ...serviceReadings(facts.runs, facts.rateLimitedAt, context.now, lookup),
    ...opsReadings(facts, context, lookup),
  ];
  return {
    signals: SIGNAL_CATALOGUE.map((definition) => ({
      definition,
      reading: readings.find((r) => r.id === definition.id) ?? {
        id: definition.id,
        state: 'not_measured',
        value: null,
        n: 0,
      },
    })),
    traced: facts.runs.length,
    unreadableDetails: facts.unreadableDetails,
  };
}
```

- [ ] **Step 10 : vérifier, puis commiter**

Run :
```bash
npx vitest run tests/unit/observability tests/unit/quality && npm run typecheck && npm run lint
```
Attendu : PASS. Les fichiers longs devront sans doute être formatés par Prettier : `npx prettier --write src/features/observability`.
```bash
git add src/features/observability tests/unit/observability
git commit -m "feat(observabilité): catalogue des 16 signaux de l'étape 1 et calcul des lectures

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8 : infrastructure — lire les faits dans `audit_logs`

**Files:**
- Create: `src/features/observability/infrastructure/repositories/observability-fact-mappers.ts`
- Create: `src/features/observability/infrastructure/repositories/drizzle-observability-facts.repository.ts`
- Test: `tests/unit/observability/observability-facts-repository.test.ts`

**Interfaces:**
- Consumes: le port (Task 7), `readOrMark` (Task 5), `AUDIT_ACTIONS` (Task 2).
- Produces: `class DrizzleObservabilityFactsRepository implements ObservabilityFactsRepository`,
  dont le constructeur prend `resolveDb: () => DatabaseInstance = getDb` ;
  `parseSqliteTime(raw: string): number | null`.

- [ ] **Step 1 : écrire le test qui échoue** (vraie base libsql en mémoire)

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import {
  DrizzleObservabilityFactsRepository,
} from '../../../src/features/observability/infrastructure/repositories/drizzle-observability-facts.repository';
import { parseSqliteTime } from '../../../src/features/observability/infrastructure/repositories/observability-fact-mappers';

let client: Client | null = null;

async function seed(rows: [string, string, string | null, string][]) {
  client = createClient({ url: ':memory:' });
  await client.execute(
    `CREATE TABLE audit_logs (id TEXT PRIMARY KEY, action TEXT NOT NULL, actor_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'success', details TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  );
  await client.execute(
    `CREATE TABLE notifications (id TEXT PRIMARY KEY, status TEXT, updated_at TEXT)`,
  );
  let i = 0;
  for (const [action, status, details, age] of rows) {
    i += 1;
    await client.execute({
      sql: `INSERT INTO audit_logs (id, action, actor_id, status, details, created_at) VALUES (?, ?, 'a', ?, ?, datetime('now', ?))`,
      args: [String(i), action, status, details, age],
    });
  }
  return new DrizzleObservabilityFactsRepository(() => drizzle(client!, { schema }));
}

afterEach(() => client?.close());

describe('parseSqliteTime', () => {
  it('lit le format datetime() de SQLite comme de l’UTC', () => {
    expect(parseSqliteTime('2026-11-06 12:00:00')).toBe(Date.UTC(2026, 10, 6, 12));
    expect(parseSqliteTime('nope')).toBeNull();
  });
});

describe('DrizzleObservabilityFactsRepository', () => {
  it('lit les runs, anciens comme nouveaux', async () => {
    const repo = await seed([
      ['AGENT_RUN', 'success', JSON.stringify({ durationMs: 4000 }), '-1 hours'],
      ['AGENT_RUN', 'failure', JSON.stringify({ durationMs: 9000, servedLink: 'mistral', firstSignalMs: 800 }), '-2 hours'],
      ['AGENT_RUN', 'success', '{oops', '-3 hours'],
      ['AGENT_RUN', 'success', JSON.stringify({ durationMs: 1 }), '-20 days'],
    ]);
    const facts = await repo.readFacts(new Date());
    expect(facts.runs).toHaveLength(3);
    expect(facts.runs.find((r) => r.status === 'failure')).toMatchObject({ servedLink: 'mistral', firstSignalMs: 800 });
    expect(facts.runs.find((r) => r.durationMs === 4000)?.servedLink).toBeNull();
    expect(facts.unreadableDetails).toBe(1);
  });

  it('lit la sonde, la remise, les doublons, les refus et le dernier événement', async () => {
    const repo = await seed([
      ['MODEL_HEALTH', 'failure', JSON.stringify({ links: [{ id: 'g', ok: false, ms: 1, error: 'x' }] }), '-5 hours'],
      ['REMINDERS_DISPATCH', 'success', JSON.stringify({ due: 1, sent: 1, failed: 0, skipped: 0, stale: 0 }), '-5 hours'],
      ['SLACK_DEDUP', 'success', JSON.stringify({ outcome: 'duplicate_shared', retryNum: 1 }), '-1 hours'],
      ['RATE_LIMITED', 'denied', null, '-1 hours'],
      ['SLACK_MESSAGE', 'success', null, '-10 minutes'],
    ]);
    const facts = await repo.readFacts(new Date());
    expect(facts.health[0]!.links[0]).toMatchObject({ id: 'g', ok: false });
    expect(facts.dispatch[0]).toMatchObject({ due: 1, sent: 1 });
    expect(facts.dedup[0]).toMatchObject({ outcome: 'duplicate_shared', retryNum: 1 });
    expect(facts.rateLimitedAt).toHaveLength(1);
    expect(Date.now() - facts.lastSlackEventAt!).toBeLessThan(15 * 60_000);
    expect(facts.strandedReminders).toBe(0);
  });

  it('une table absente ne tue que ses propres faits', async () => {
    client = createClient({ url: ':memory:' });
    const repo = new DrizzleObservabilityFactsRepository(() => drizzle(client!, { schema }));
    const facts = await repo.readFacts(new Date());
    expect(facts.runs).toEqual([]);
    expect(facts.strandedReminders).toBeNull();
    expect(facts.unreadableTables).toEqual(expect.arrayContaining(['audit_logs', 'notifications']));
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/unit/observability/observability-facts-repository.test.ts`
Attendu : FAIL.

- [ ] **Step 3 : `observability-fact-mappers.ts`**

```ts
import type {
  DedupFact,
  DedupOutcome,
  DispatchFact,
  HealthFact,
  RunFact,
  ServedLinkFact,
} from '../../domain/ports/observability-facts.repository';

const OUTCOMES: readonly DedupOutcome[] = ['duplicate_local', 'duplicate_shared', 'reclaimed_local', 'reclaimed_shared'];
const LINKS: readonly string[] = ['groq', 'google', 'mistral', 'unknown'];

export function parseSqliteTime(raw: string): number | null {
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
}

export function parseDetails(raw: unknown): Record<string, unknown> | null | 'unreadable' {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  try {
    const parsed: unknown = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

function ms(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function toRunFact(at: number, status: string, details: Record<string, unknown> | null): RunFact {
  const d = details ?? {};
  const link = typeof d.servedLink === 'string' && LINKS.includes(d.servedLink) ? (d.servedLink as ServedLinkFact) : null;
  return {
    at,
    status,
    durationMs: ms(d.durationMs),
    queueMs: ms(d.queueMs),
    firstSignalMs: ms(d.firstSignalMs),
    modelMs: ms(d.modelMs),
    postMs: ms(d.postMs),
    servedLink: link,
  };
}

export function toDedupFact(at: number, details: Record<string, unknown> | null): DedupFact | null {
  const outcome = details?.outcome;
  if (typeof outcome !== 'string' || !OUTCOMES.includes(outcome as DedupOutcome)) {
    return null;
  }
  const retry = details?.retryNum;
  return { at, outcome: outcome as DedupOutcome, retryNum: typeof retry === 'number' ? retry : null };
}

export function toHealthFact(at: number, details: Record<string, unknown> | null): HealthFact | null {
  const links = details?.links;
  if (!Array.isArray(links)) {
    return null;
  }
  return {
    at,
    links: links
      .filter((l): l is Record<string, unknown> => Boolean(l) && typeof l === 'object')
      .map((l) => ({
        id: String(l.id ?? 'inconnu'),
        ok: l.ok === true,
        ms: count(l.ms),
        ...(typeof l.error === 'string' ? { error: l.error.slice(0, 200) } : {}),
      })),
  };
}

export function toDispatchFact(at: number, details: Record<string, unknown> | null): DispatchFact | null {
  if (!details) {
    return null;
  }
  return {
    at,
    due: count(details.due),
    sent: count(details.sent),
    failed: count(details.failed),
    skipped: count(details.skipped),
    stale: count(details.stale),
  };
}
```

- [ ] **Step 4 : `drizzle-observability-facts.repository.ts`**

```ts
import { sql } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { readOrMark } from '../../../../infrastructure/database/read-or-mark';
import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import {
  OBSERVABILITY_WINDOW_DAYS,
  type ObservabilityFacts,
  type ObservabilityFactsRepository,
} from '../../domain/ports/observability-facts.repository';
import {
  parseDetails,
  parseSqliteTime,
  toDedupFact,
  toDispatchFact,
  toHealthFact,
  toRunFact,
} from './observability-fact-mappers';

const WINDOW = `-${OBSERVABILITY_WINDOW_DAYS} days`;
const CAP = 3000;

interface Row {
  action: string;
  status: string;
  details: unknown;
  created_at: string;
}

export class DrizzleObservabilityFactsRepository implements ObservabilityFactsRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async readFacts(_now: Date): Promise<ObservabilityFacts> {
    const db = this.resolveDb();
    const unreadable: string[] = [];
    const [rows, stranded, lastEvent] = await Promise.all([
      readOrMark(['audit_logs'], unreadable, () =>
        db.all<Row>(sql`
          SELECT action, status, details, created_at FROM audit_logs
          WHERE action IN (${AUDIT_ACTIONS.agentRun}, ${AUDIT_ACTIONS.rateLimited},
                           ${AUDIT_ACTIONS.slackDedup}, ${AUDIT_ACTIONS.modelHealth},
                           ${AUDIT_ACTIONS.remindersDispatch})
            AND julianday(created_at) >= julianday('now', ${WINDOW})
          ORDER BY created_at DESC
          LIMIT ${CAP}
        `),
      ),
      readOrMark(['notifications'], unreadable, () =>
        db.all<{ stranded: number }>(sql`
          SELECT COUNT(*) AS stranded FROM notifications
          WHERE status = 'sending' AND julianday(updated_at) < julianday('now', '-6 hours')
        `),
      ),
      readOrMark(['audit_logs'], unreadable, () =>
        db.all<{ last: string | null }>(sql`
          SELECT MAX(created_at) AS last FROM audit_logs
          WHERE action IN (${AUDIT_ACTIONS.slackMessage}, ${AUDIT_ACTIONS.agentRun}, ${AUDIT_ACTIONS.rateLimited})
        `),
      ),
    ]);
    return { ...this.split(rows), strandedReminders: unreadable.includes('notifications') ? null : Number(stranded[0]?.stranded ?? 0), lastSlackEventAt: lastEvent[0]?.last ? parseSqliteTime(lastEvent[0].last) : null, unreadableTables: unreadable };
  }

  private split(rows: Row[]) {
    const facts = { runs: [] as ObservabilityFacts['runs'][number][], rateLimitedAt: [] as number[], dedup: [] as ObservabilityFacts['dedup'][number][], health: [] as ObservabilityFacts['health'][number][], dispatch: [] as ObservabilityFacts['dispatch'][number][], unreadableDetails: 0 };
    for (const row of rows) {
      const at = parseSqliteTime(row.created_at);
      const details = parseDetails(row.details);
      if (at === null || details === 'unreadable') {
        facts.unreadableDetails += 1;
        continue;
      }
      if (row.action === AUDIT_ACTIONS.agentRun) {
        facts.runs.push(toRunFact(at, row.status, details));
      } else if (row.action === AUDIT_ACTIONS.rateLimited) {
        facts.rateLimitedAt.push(at);
      } else if (row.action === AUDIT_ACTIONS.slackDedup) {
        const fact = toDedupFact(at, details);
        if (fact) { facts.dedup.push(fact); }
      } else if (row.action === AUDIT_ACTIONS.modelHealth) {
        const fact = toHealthFact(at, details);
        if (fact) { facts.health.push(fact); }
      } else {
        const fact = toDispatchFact(at, details);
        if (fact) { facts.dispatch.push(fact); }
      }
    }
    return facts;
  }
}
```
Lancer ensuite `npx prettier --write` sur le fichier : il éclatera les lignes longues. La fenêtre est calculée par SQLite (`'now'`), comme au tableau de bord. Si ESLint signale `_now` comme inutilisé, garder le paramètre (il fait partie du port) et ajouter `void _now;` en première ligne du corps.

- [ ] **Step 5 : vérifier, puis commiter**

Run : `npx prettier --write src/features/observability && npx vitest run tests/unit/observability && npm run typecheck && npx vitest run tests/unit/quality/architecture.test.ts`
```bash
git add src/features/observability tests/unit/observability/observability-facts-repository.test.ts
git commit -m "feat(observabilité): lecture des faits dans audit_logs — une table illisible ne tue que ses signaux

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9 : routes, page et enregistrement

**Files:**
- Create: `src/api/observability.route.ts`, `src/api/observability-page.ts`, `src/api/observability-page.script.ts`, `src/api/observability-page.styles.ts`
- Modify: `src/mastra/index.ts` (imports et `apiRoutes`)
- Test: `tests/unit/observability/observability-route.test.ts`

**Interfaces:**
- Consumes: `authorizeDashboard` (`src/api/dashboard.route.ts`), `buildObservabilitySnapshot` (Task 7),
  `DrizzleObservabilityFactsRepository` (Task 8).
- Produces:
  - `OBSERVABILITY_PATH = '/observability'`, `OBSERVABILITY_SIGNALS_PATH = '/observability/signals'` ;
  - `observabilityPageRoute`, `observabilitySignalsRoute` ;
  - `readDeploymentCommit(env?: NodeJS.ProcessEnv): string | null`.

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect } from 'vitest';

import { OBSERVABILITY_PAGE } from '../../../src/api/observability-page';
import { readDeploymentCommit } from '../../../src/api/observability.route';

describe('page /observability', () => {
  it('la coquille ne porte aucun chiffre ni aucune donnée', () => {
    expect(OBSERVABILITY_PAGE).toContain('<title>Marcel — observabilité</title>');
    expect(OBSERVABILITY_PAGE).toContain('/observability/signals');
    expect(OBSERVABILITY_PAGE).not.toMatch(/\b\d+\s?ms\b/);
  });

  it('le jeton passe par un en-tête, jamais par l’URL', () => {
    expect(OBSERVABILITY_PAGE).toContain("'Authorization'");
    expect(OBSERVABILITY_PAGE).not.toMatch(/\?token=/);
  });
});

describe('readDeploymentCommit', () => {
  it('lit VERCEL_GIT_COMMIT_SHA, sinon null', () => {
    expect(readDeploymentCommit({ VERCEL_GIT_COMMIT_SHA: ' abc ' })).toBe('abc');
    expect(readDeploymentCommit({})).toBeNull();
  });
});
```

- [ ] **Step 2 : vérifier l'échec**

Run : `npx vitest run tests/unit/observability/observability-route.test.ts`
Attendu : FAIL.

- [ ] **Step 3 : `observability.route.ts`**

```ts
import { registerApiRoute } from '@mastra/core/server';

import { DrizzleObservabilityFactsRepository } from '../features/observability/infrastructure/repositories/drizzle-observability-facts.repository';
import { buildObservabilitySnapshot } from '../features/observability/domain/services/observability-snapshot';
import type { ObservabilityFactsRepository } from '../features/observability/domain/ports/observability-facts.repository';
import { logger } from '../shared/logger';
import { authorizeDashboard } from './dashboard.route';
import { OBSERVABILITY_PAGE } from './observability-page';

export const OBSERVABILITY_PATH = '/observability';

export const OBSERVABILITY_SIGNALS_PATH = '/observability/signals';

export function readDeploymentCommit(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.VERCEL_GIT_COMMIT_SHA?.trim() || null;
}

let repository: ObservabilityFactsRepository | null = null;

function getRepository(): ObservabilityFactsRepository {
  repository ??= new DrizzleObservabilityFactsRepository();
  return repository;
}

export const observabilityPageRoute = registerApiRoute(OBSERVABILITY_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Observabilité — la coquille, sans aucune donnée',
    description: 'Sert la page. Les signaux sont demandés ensuite par le navigateur avec un jeton.',
    tags: ['observability'],
    responses: { 200: { description: 'Page servie' } },
  },
  handler: (c) =>
    c.newResponse(OBSERVABILITY_PAGE, 200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    }),
});

export const observabilitySignalsRoute = registerApiRoute(OBSERVABILITY_SIGNALS_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Les signaux d’observabilité',
    description: 'Lecture seule, aucun appel de modèle, aucun contenu de message.',
    tags: ['observability'],
    responses: {
      200: { description: 'Instantané' },
      401: { description: 'Jeton absent ou faux' },
      503: { description: 'DASHBOARD_TOKEN non configuré' },
    },
  },
  handler: async (c) => {
    const verdict = authorizeDashboard(c.req.header('authorization'), process.env.DASHBOARD_TOKEN);
    if (!verdict.ok) {
      logger.warn('Observabilité refusée', { reason: verdict.reason });
      return c.json({ ok: false, reason: verdict.reason }, verdict.status);
    }
    const now = new Date();
    try {
      const facts = await getRepository().readFacts(now);
      return c.json({
        ok: true,
        at: now.toISOString(),
        unreadableTables: facts.unreadableTables,
        ...buildObservabilitySnapshot(facts, {
          now: now.getTime(),
          deploymentCommit: readDeploymentCommit(),
        }),
      });
    } catch (error) {
      logger.error('Lecture de l’observabilité impossible', { error });
      return c.json({ ok: false, reason: 'facts_unavailable' }, 503);
    }
  },
});
```

- [ ] **Step 4 : `observability-page.ts`**

```ts
import { OBSERVABILITY_STYLES } from './observability-page.styles';
import { OBSERVABILITY_SCRIPT } from './observability-page.script';

export const OBSERVABILITY_PAGE = String.raw`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Marcel — observabilité</title>
<style>
${OBSERVABILITY_STYLES}</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Marcel fonctionne-t-il ?</h1>
    <p class="lede">Chaque signal pose une question, porte un seuil justifié et dit quoi faire s'il
    rougit. Un signal gris n'a pas assez d'observations pour conclure : ce n'est pas un vert.</p>
    <div class="bar">
      <input id="token" type="password" placeholder="Jeton du tableau de bord" autocomplete="off" />
      <button id="go">Ouvrir</button>
      <span class="state" id="state">—</span>
    </div>
    <div id="band" class="band"></div>
  </header>
  <main id="main"></main>
  <footer id="foot">Lecture seule, aucun appel de modèle, aucun contenu de message.</footer>
</div>
<script>
${OBSERVABILITY_SCRIPT}</script>
</body>
</html>`;
```

- [ ] **Step 5 : `observability-page.styles.ts`**

```ts
export const OBSERVABILITY_STYLES = String.raw`  :root {
    --ink: #101418; --paper: #f6f5f2; --slate: #616c6b; --rule: rgba(16,20,24,.13);
    --ok: #0e6b57; --warn: #a86a00; --crit: #a33420; --grey: #8a8f8e;
    --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --ink: #e8e6e1; --paper: #0e1214; --slate: #8f9b98; --rule: rgba(232,230,225,.16);
      --ok: #4fbfa2; --warn: #e0b04c; --crit: #e0765c; --grey: #6f7776;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 2rem 16px 4rem; background: var(--paper); color: var(--ink);
    font: 16px/1.5 system-ui, sans-serif; }
  .wrap { max-width: 1100px; margin: 0 auto; }
  h1 { font-size: 1.6rem; margin: 0 0 .4rem; }
  h2 { font-size: 1.1rem; margin: 2rem 0 .6rem; border-bottom: 1px solid var(--rule); padding-bottom: .3rem; }
  .lede, footer { color: var(--slate); }
  .bar { display: flex; gap: .5rem; flex-wrap: wrap; margin: 1rem 0; }
  input, button { font: inherit; padding: .4rem .7rem; border: 1px solid var(--rule);
    background: transparent; color: var(--ink); border-radius: 4px; }
  .band { display: flex; gap: 1rem; flex-wrap: wrap; font-family: var(--mono); font-size: .9rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: .8rem; }
  .card { border: 1px solid var(--rule); border-left: 4px solid var(--grey); border-radius: 4px; padding: .7rem .8rem; }
  .card.ok { border-left-color: var(--ok); } .card.warn { border-left-color: var(--warn); }
  .card.critical { border-left-color: var(--crit); }
  .label { font-size: .85rem; color: var(--slate); }
  .value { font-family: var(--mono); font-size: 1.4rem; margin: .2rem 0; overflow-wrap: anywhere; }
  .n, .detail { font-family: var(--mono); font-size: .8rem; color: var(--slate); }
  details { margin-top: .4rem; font-size: .85rem; }
  .hist { display: flex; align-items: flex-end; gap: 2px; height: 40px; margin-top: .4rem; }
  .hist span { flex: 1; background: var(--slate); opacity: .6; min-height: 1px; }
  .spark { width: 100%; height: 28px; margin-top: .3rem; }
  .spark polyline { fill: none; stroke: var(--slate); stroke-width: 1.5; }
`;
```

- [ ] **Step 6 : `observability-page.script.ts`**

```ts
export const OBSERVABILITY_SCRIPT = String.raw`(function () {
  var LAYERS = [['service', 'Service'], ['freshness', 'Fraîcheur'], ['health', 'Santé'], ['idempotence', 'Idempotence et reprises']];
  var STATES = { ok: 'ok', warn: 'attention', critical: 'critique', insufficient_sample: 'échantillon insuffisant', no_data_yet: 'rien encore', not_measured: 'non mesuré' };
  var UNITS = { ms: ' ms', percent: ' %', count: '', per_day: ' / jour', hours: ' h', ratio: ' KO', text: '' };
  var KEY = 'marcel-observability-token';
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function spark(series) {
    if (!series) { return ''; }
    var vals = series.map(function (p) { return p.value; });
    var max = Math.max.apply(null, vals.filter(function (v) { return v !== null; }).concat([1]));
    var pts = series.map(function (p, i) {
      return p.value === null ? null : (i * 100 / (series.length - 1)) + ',' + (28 - p.value / max * 26);
    }).filter(Boolean).join(' ');
    return '<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none"><polyline points="' + pts + '"/></svg>';
  }

  function hist(h) {
    if (!h) { return ''; }
    var max = Math.max.apply(null, h.map(function (b) { return b.count; }).concat([1]));
    return '<div class="hist" title="≤2 s, ≤5 s, ≤10 s, ≤15 s, ≤25 s, au-delà">' + h.map(function (b) {
      return '<span style="height:' + (b.count / max * 100) + '%"></span>';
    }).join('') + '</div>';
  }

  function card(s) {
    var d = s.definition, r = s.reading;
    var value = r.value === null ? '—' : esc(r.value) + (UNITS[d.unit] || '');
    var detail = r.detail ? Object.keys(r.detail).map(function (k) { return esc(k) + ' ' + esc(r.detail[k] === null ? '—' : r.detail[k]); }).join(' · ') : '';
    var t = d.thresholds;
    var src = d.source.from ? d.source.from.join(' · ') : d.source.notMeasured;
    return '<div class="card ' + r.state + '">'
      + '<div class="label">' + esc(d.label) + ' — ' + esc(STATES[r.state]) + '</div>'
      + '<div class="value">' + value + '</div>'
      + '<div class="n">n = ' + r.n + ' · fenêtre ' + esc(d.window) + '</div>'
      + (detail ? '<div class="detail">' + detail + '</div>' : '')
      + hist(r.histogram) + spark(r.series)
      + '<details><summary>Fiche</summary>'
      + '<p><b>Question</b> : ' + esc(d.question) + '</p>'
      + (t ? '<p><b>Seuils</b> : attention ' + esc(t.warn) + (t.critical !== undefined ? ', critique ' + esc(t.critical) : '') + ' — ' + esc(t.justification) + '</p>' : '')
      + '<p><b>Si rouge</b> : ' + esc(d.action) + '</p>'
      + '<p><b>Propriétaire</b> : ' + esc(d.owner) + ' · <b>Source</b> : ' + esc(src) + '</p>'
      + '</details></div>';
  }

  function render(data) {
    var counts = {};
    data.signals.forEach(function (s) { counts[s.reading.state] = (counts[s.reading.state] || 0) + 1; });
    $('band').innerHTML = Object.keys(STATES).filter(function (k) { return counts[k]; }).map(function (k) {
      return '<span>' + esc(STATES[k]) + ' : ' + counts[k] + '</span>';
    }).join('');
    $('main').innerHTML = LAYERS.map(function (l) {
      var cards = data.signals.filter(function (s) { return s.definition.layer === l[0]; }).map(card).join('');
      return '<h2>' + esc(l[1]) + '</h2><div class="grid">' + cards + '</div>';
    }).join('');
    $('foot').textContent = data.traced + ' exécutions tracées sur 14 jours'
      + (data.unreadableDetails ? ', ' + data.unreadableDetails + ' traces illisibles' : '')
      + (data.unreadableTables.length ? ' · tables illisibles : ' + data.unreadableTables.join(', ') : '')
      + '. Une trace peut manquer : l’audit ne bloque jamais une réponse.';
    $('state').textContent = 'à jour ' + new Date(data.at).toLocaleTimeString('fr-FR');
  }

  function load() {
    var token = '';
    try { token = sessionStorage.getItem(KEY) || ''; } catch (e) {}
    if (!token) { $('state').textContent = 'jeton requis'; return; }
    fetch('/observability/signals', { headers: { 'Authorization': 'Bearer ' + token } })
      .then(function (res) { return res.json().then(function (body) { return { status: res.status, body: body }; }); })
      .then(function (x) {
        if (!x.body.ok) { $('state').textContent = 'refusé (' + x.status + ')'; return; }
        render(x.body);
      })
      .catch(function () { $('state').textContent = 'lecture impossible'; });
  }

  $('go').addEventListener('click', function () {
    try { sessionStorage.setItem(KEY, $('token').value.trim()); } catch (e) {}
    load();
  });
  load();
  setInterval(load, 60000);
})();
`;
```

- [ ] **Step 7 : enregistrer les routes dans `src/mastra/index.ts`**

À côté de l'import de `dashboard.route` :
```ts
import { observabilityPageRoute, observabilitySignalsRoute } from '../api/observability.route';
```
Dans `apiRoutes`, juste après `dashboardMetricsRoute,` :
```ts
      observabilityPageRoute,
      observabilitySignalsRoute,
```
Si Vercel a besoin d'une règle de routage par chemin (à vérifier dans `vercel.json` et
`scripts/fix-vercel-output.js` en cherchant `dashboard`), ajouter `/observability` de la même façon
que `/dashboard`.

- [ ] **Step 8 : vérifier, puis commiter**

Run :
```bash
npx vitest run tests/unit/observability tests/unit/dashboard tests/unit/quality && npm run typecheck && npm run lint
```
```bash
git add src/api/observability* src/mastra/index.ts tests/unit/observability/observability-route.test.ts vercel.json scripts/fix-vercel-output.js
git commit -m "feat(observabilité): page /observability et JSON des signaux derrière DASHBOARD_TOKEN

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
(Ne mettre `vercel.json` et `fix-vercel-output.js` dans le commit que s'ils ont été modifiés.)

---

### Task 10 : documentation, vérification complète, déploiement, sonde

**Files:**
- Create: `docs/conception/observability.md`
- Modify: `CHANGELOG.md`, `presentation.md` (non versionnés), `CLAUDE.md` (non versionné, bannière)

- [ ] **Step 1 : `docs/conception/observability.md`**

Même format que `docs/conception/dashboard.md`. Il faut au minimum ces entrées, chacune ancrée sur
une déclaration réelle :
- ``## `features/observability/domain/services/signal-stats.ts` `` → **Avant `export function percentile(`** :
  pourquoi les percentiles sont calculés sur les événements, avec la méthode du rang le plus proche
  (leçon 03 §3.4) ;
- même fichier, **Avant `export function judge(`** : pourquoi `insufficient_sample` est gris et
  n'est jamais vert, et pourquoi `no_data_yet` passe avant ;
- ``## `features/observability/domain/services/signal-catalogue-service.ts` `` →
  **Avant `export const SERVICE_SIGNALS`** : la règle de la leçon 05 (question, propriétaire,
  fréquence, seuil, action) et le fait que les seuils sont provisoires (spec §11) ;
- ``## `features/observability/domain/services/signal-readings-service.ts` `` →
  **Avant `export function serviceReadings(`** : les lignes `AGENT_RUN` antérieures au 2026-11-06
  n'ont pas `servedLink` (`null`) et ne comptent pas comme « illisibles » ;
- ``## `features/notification/infrastructure/handlers/event-dedup.ts` `` →
  **Avant `function auditDedup(`** : on n'écrit que sur doublon ou reprise, jamais sur le chemin
  nominal de l'acquittement (leçon 06 : tentatives contre effets).

- [ ] **Step 2 : vérification complète** (skill `kisso-verify`)

Run :
```bash
npm run typecheck && npm run lint && npm run test:unit
```
Attendu : 0 erreur, 0 warning, tous les tests verts. Coller la sortie réelle.

- [ ] **Step 3 : déployer en production**

Run : `npx vercel --prod --yes`
Noter l'identifiant du déploiement.

- [ ] **Step 4 : sonder** (`$TOKEN` = `DASHBOARD_TOKEN` lu dans `.env`, jamais affiché)

```bash
BASE=https://<domaine de production>
curl -s -o /dev/null -w '%{http_code}\n' $BASE/observability
curl -s -o /dev/null -w '%{http_code}\n' $BASE/observability/signals
curl -s -H "Authorization: Bearer $TOKEN" $BASE/observability/signals | head -c 600
```
Attendu : `200`, `401`, puis un JSON `ok: true` avec 16 signaux. Envoyer ensuite un vrai DM à
Marcel, puis relire `/observability/signals` : `served_by_mix` doit avoir `n ≥ 1` et
`servedLink` ≠ `unknown`. **Si c'est `unknown`, l'écrire tel quel dans le compte rendu.**

- [ ] **Step 5 : documents locaux**

- `CHANGELOG.md` : nouvelle entrée datée 2026-11-06, « Observabilité, étape 1 », avec le
  déploiement et le résultat de la sonde.
- `presentation.md` §6.3 et §5 : corriger « 10 des 32 métriques n'ont pas de source / la latence
  est jetée ». Depuis le 2026-08-25, `AGENT_RUN` porte la durée, et depuis aujourd'hui le maillon
  servi ; ajouter `/observability` aux apports.
- `CLAUDE.md` : une ligne dans la bannière d'état.

- [ ] **Step 6 : commiter la documentation versionnée**

```bash
git add docs/conception/observability.md
git commit -m "docs(conception): observability — pourquoi des percentiles sur événements, des fiches et des traces sans contenu

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Couverture de la spec (auto-relecture)

| Spec | Tâche |
|---|---|
| §3 modèle de signal, états, percentiles sur événements | 6, 7 |
| §4.1 enrichissement `AGENT_RUN` | 1, 2 |
| §4.1 `SLACK_DEDUP` | 3 |
| §4.1 `MODEL_HEALTH`, `REMINDERS_DISPATCH` | 4 |
| §4.1 commit déployé | 7 (`deployment_commit`), 9 (`readDeploymentCommit`) |
| §4.2 les 16 signaux | 7 |
| §4.3 page, bandeau, fiches, histogramme, « N exécutions tracées » | 9 |
| §7 aucun contenu, test sur le JSON | 3 (trace), 7 (instantané) |
| §8 erreurs : table illisible, détails illisibles | 5, 8 |
| §9 tests | chaque tâche |
| §10 livraison et sonde | 10 |

Écarts assumés par rapport à la spec :
- La **date** du déploiement n'est pas disponible au runtime. `deployment_commit` n'affiche que le
  commit ; l'âge viendra à l'étape 3 avec `EVAL_RUN`.
- La **décomposition** de la durée est affichée en p50 par phase dans le détail. Les barres empilées
  de la spec sont remplacées par cette ligne de détail, plus sobre ; à revoir si elle se lit mal.
