# Observabilité étape 2 — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** passer `/observability` de 16 à environ 60 signaux répartis en dix onglets, filtrables
par fenêtre, agent, maillon et surface, en ajoutant les traces aujourd'hui absentes : palier de
routage, échecs de maillon, durée des outils, cache de prompt, entités non ancrées, court-circuits.

**Architecture :** les écritures enrichissent `AGENT_RUN.details` et créent une action
`SHORT_CIRCUIT`, sans DDL. Un `AsyncLocalStorage` (`turn-recorder`) recueille, pendant
`agent.generate()`, ce que la chaîne de modèles et les outils observent. À la lecture, des
fonctions pures dérivent les verdicts (trajectoire, mauvais aiguillage, reformulation, dérive),
le catalogue est rejoué sur les faits filtrés côté serveur, et la page rend dix onglets avec des
graphiques SVG faits main.

**Tech Stack :** TypeScript 6 strict, Mastra 1.57, AI SDK, Drizzle + libsql, Vitest 4, Node
`AsyncLocalStorage`, page HTML/ES5 servie par `registerApiRoute`.

**Spec :** `docs/superpowers/specs/2026-11-09-observability-stage-2-design.md` (commit `73f93eb`).
Lire la spec **avant** chaque tâche : ce plan l'applique, il ne la remplace pas.

## Global Constraints

- **Aucun appel de modèle ajouté. Aucun DDL** : tout passe par `audit_logs`.
- **Jamais écrit** : texte de message, mot-clé de routage reconnu, message d'erreur de
  fournisseur, arguments ou résultats d'outil, texte de réponse, nom, email ou identifiant Slack
  d'une personne dans l'instantané.
- **Aucun commentaire dans `src/`** (`tests/unit/quality/comments-live-in-docs.test.ts`). Le
  pourquoi va dans `docs/conception/observability.md`, ancré sur la **déclaration**, jamais sur un
  numéro de ligne.
- **Fonctions ≤ 100 lignes** (`tests/unit/quality/function-length.test.ts`). Fichiers nouveaux
  ≤ 200 lignes : c'est une convention, aucun test ne la vérifie.
- **Règle de dépendance** (`tests/unit/quality/architecture.test.ts`) : `domain` n'importe ni
  `application` ni `infrastructure` ; `src/shared/` n'importe aucune feature.
- Bornes de mot Unicode : toujours `(?<![\p{L}\p{N}])…(?![\p{L}\p{N}])` avec le drapeau `u`,
  jamais `\b`.
- Toute valeur insérée dans le DOM passe par `esc()`.
- Les seuils sont **provisoires** ; chacun porte sa justification (le test du catalogue l'exige).
- Les lignes antérieures à l'étape 2 donnent `not_measured` pour les signaux ★, **jamais 0**.
- Après chaque tâche : `npm run typecheck && npm run test:unit`, puis `npm run lint` avant le
  commit.
- Trailer de chaque commit : `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Les `*.md` de la racine sont ignorés par git ; ne versionner que sous `docs/`.

## Carte des fichiers

| Fichier | Rôle | Tâche |
|---|---|---|
| `src/features/notification/domain/services/agent-routing.ts` | `explainRoute`, `KNOWN_AGENT_IDS` exporté | 1 |
| `src/shared/observability/turn-recorder.ts` | contexte de tour, `runInTurn`, `threadKey` | 2 |
| `src/shared/observability/link-failure.ts` | `classifyLinkFailure` | 2 |
| `src/shared/llm/model-fallback.ts` | pousse `failedLinks` | 2 |
| `src/shared/observability/tool-timing.ts` | `withToolTiming`, `timeTools` | 3 |
| `src/mastra/agent-tools.ts` | enveloppe tous les outils | 3 |
| `src/shared/observability/ungrounded-entities.ts` | `countUngroundedEntities` | 4 |
| `src/features/notification/infrastructure/handlers/agent-model-call.ts` | appel du modèle dans un tour | 5 |
| `…/handlers/agent-run-audit.ts`, `agent-turn-epilogue.ts`, `agent-pipeline.ts`, `agent-run-logs.ts`, `handler-internals.ts` | champs ajoutés à `AGENT_RUN` | 5 |
| `src/shared/audit-actions.ts` | `shortCircuit` | 6 |
| `…/handlers/short-circuit-audit.ts` | `auditShortCircuit` | 6 |
| `…/handlers/message-context.ts`, `handle-message.ts`, `profile-done-check.ts` | trois sites d'écriture | 6 |
| `src/features/observability/domain/ports/observability-facts.repository.ts` | faits enrichis | 7 |
| `src/features/observability/infrastructure/repositories/*` | lecture des nouvelles traces | 7 |
| `src/features/observability/domain/services/fact-filters.ts` | `parseFilters`, `filterFacts` | 7 |
| `src/features/observability/domain/services/run-derivations.ts` | trajectoire, aiguillage, reformulation, économies, coût | 8 |
| `src/features/observability/domain/services/drift.ts` | Jensen-Shannon, Kolmogorov-Smirnov | 8 |
| `src/features/observability/domain/value-objects/signal.ts` | `tab`, `filterableBy`, `breakdown`, `unfiltered` | 9 |
| `src/features/observability/domain/services/signal-catalogue-*.ts` | fiches des dix onglets | 9, 10 |
| `src/features/observability/domain/services/readings-*.ts` | calcul des lectures | 9, 10 |
| `src/features/observability/domain/services/observability-snapshot.ts` | filtres, `available`, `facts` | 10 |
| `src/api/observability-serve.ts`, `observability.route.ts` | route filtrée, cache 30 s | 11 |
| `src/api/observability-page*.ts`, `observability-tabs.script.ts`, `observability-charts.script.ts` | page | 12 |
| `docs/conception/observability.md`, `CHANGELOG.md`, `CLAUDE.md` | documentation | 13 |
| `tests/helpers/observability-facts.ts` | fabriques `emptyFacts`, `runFact` | 7 |
| `tests/helpers/short-circuit-payloads.ts` | une charge d'essai par court-circuit | 6 |

---

### Task 1 : `explainRoute` — le palier de routage devient lisible

**Files :**
- Modify : `src/features/notification/domain/services/agent-routing.ts` (la fonction
  `routeToAgent` et la constante `KNOWN_AGENT_IDS`)
- Test : `tests/unit/notification/explain-route.test.ts`

**Interfaces :**
- Produces :
  ```ts
  export type RouteTier =
    | 'reminder' | 'escape' | 'channel_invite' | 'structural'
    | 'sticky' | 'sticky_overridden' | 'topic' | 'default';
  export interface RouteExplanation {
    readonly agentId: string;
    readonly tier: RouteTier;
    readonly requiredTool: string | null;
  }
  export function explainRoute(text: string, stickyAgentId?: string): RouteExplanation;
  export function routeToAgent(text: string, stickyAgentId?: string): string; // = explainRoute(...).agentId
  export const KNOWN_AGENT_IDS: ReadonlySet<string>;
  ```

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect } from 'vitest';

import {
  explainRoute,
  routeToAgent,
} from '../../../src/features/notification/domain/services/agent-routing';

describe('explainRoute', () => {
  it.each([
    ['rappelle-moi jeudi de relire le guide', undefined, 'reminder', 'notificationAgent'],
    ['un email pour le candidat jean', undefined, 'escape', 'recruitmentAgent'],
    ['génère le guide en PDF', undefined, 'topic', 'onboardingOrchestrator'],
    ['résume <#C0BMLKC4S5T|kisso-hq>', undefined, 'structural', 'knowledgeAgent'],
    ['et pour la suite ?', 'notificationAgent', 'sticky', 'notificationAgent'],
    ['génère le guide en PDF', 'notificationAgent', 'sticky_overridden', 'onboardingOrchestrator'],
    ['bonjour tout le monde', undefined, 'default', 'onboardingOrchestrator'],
  ])('« %s » (collant %s) → palier %s, agent %s', (text, sticky, tier, agentId) => {
    const route = explainRoute(text, sticky);
    expect(route.tier).toBe(tier);
    expect(route.agentId).toBe(agentId);
  });

  it('nomme l’outil exigé par la bande, et rien sur le défaut', () => {
    expect(explainRoute('génère le guide en PDF').requiredTool).toBe('generateDocument');
    expect(explainRoute('bonjour tout le monde').requiredTool).toBeNull();
  });

  it('le collant ne revendique un outil que s’il le porte', () => {
    const route = explainRoute('envoie-le par email', 'onboardingOrchestrator');
    expect(route.tier).toBe('sticky');
    expect(route.requiredTool).toBeNull();
  });

  it('routeToAgent ≡ explainRoute().agentId sur tout un corpus', () => {
    const corpus = [
      'génère le guide en PDF', 'résume <#C0BMLKC4S5T|kisso-hq>', 'qui s’occupe du backend ?',
      'crée un profil pour Awa', 'rappelle-moi lundi', 'invite Awa dans #random', 'merci',
      'envoie un message à Karyl', 'entretien avec jean@exemple.com', 'quels canaux existent ?',
    ];
    for (const sticky of [undefined, 'notificationAgent', 'knowledgeAgent', 'inconnu']) {
      for (const text of corpus) {
        expect(routeToAgent(text, sticky)).toBe(explainRoute(text, sticky).agentId);
      }
    }
  });
});
```

- [ ] **Step 2 : vérifier qu'il échoue**

Run : `npx vitest run tests/unit/notification/explain-route.test.ts`
Expected : FAIL, `explainRoute is not a function`.

Si une ligne du `it.each` échoue sur l'**agent** une fois la fonction écrite, la phrase d'essai
est fausse, pas la fonction : la remplacer par une phrase du même palier tirée des tests de
routage existants (`tests/unit/notification/*routing*.test.ts`), sans toucher au routage.

- [ ] **Step 3 : implémenter**

Dans `agent-routing.ts`, remplacer `routeToAgent` par :

```ts
export type RouteTier =
  | 'reminder'
  | 'escape'
  | 'channel_invite'
  | 'structural'
  | 'sticky'
  | 'sticky_overridden'
  | 'topic'
  | 'default';

export interface RouteExplanation {
  readonly agentId: string;
  readonly tier: RouteTier;
  readonly requiredTool: string | null;
}

export function explainRoute(text: string, stickyAgentId?: string): RouteExplanation {
  const lowerText = (text ?? '').toLowerCase();
  const matchesAny = (keywords: readonly string[]): boolean =>
    keywords.some((keyword) => matchesKeyword(lowerText, keyword));

  if (asksForAScheduledReminder(lowerText)) {
    return { agentId: 'notificationAgent', tier: 'reminder', requiredTool: 'scheduleReminder' };
  }

  for (const [agentId, keywords] of ESCAPE_INTENTS) {
    if (matchesAny(keywords)) {
      return { agentId, tier: 'escape', requiredTool: null };
    }
  }

  if (asksForAChannelInvite(lowerText)) {
    return {
      agentId: 'onboardingOrchestrator',
      tier: 'channel_invite',
      requiredTool: 'inviteToChannel',
    };
  }

  const structural = CHANNEL_TOKEN_PATTERN.test(lowerText)
    ? TOPIC_BANDS.find((band) => band.pattern === CHANNEL_TOKEN_PATTERN)
    : undefined;

  const topic =
    structural ??
    TOPIC_BANDS.find(
      (band) => matchesAny(band.keywords) || (band.pattern?.test(lowerText) ?? false),
    );

  if (stickyAgentId && KNOWN_AGENT_IDS.has(stickyAgentId)) {
    const stickyCannotServe =
      topic !== undefined &&
      topic.overridesSticky &&
      !agentHasTool(stickyAgentId, topic.requiredTool);
    if (!stickyCannotServe) {
      const carries = topic !== undefined && agentHasTool(stickyAgentId, topic.requiredTool);
      return {
        agentId: stickyAgentId,
        tier: 'sticky',
        requiredTool: carries ? topic.requiredTool : null,
      };
    }
    return { agentId: topic.agentId, tier: 'sticky_overridden', requiredTool: topic.requiredTool };
  }

  if (topic) {
    return {
      agentId: topic.agentId,
      tier: structural ? 'structural' : 'topic',
      requiredTool: topic.requiredTool,
    };
  }

  return { agentId: DEFAULT_AGENT_ID, tier: 'default', requiredTool: null };
}

export function routeToAgent(text: string, stickyAgentId?: string): string {
  return explainRoute(text, stickyAgentId).agentId;
}
```

Dans la branche `sticky_overridden`, TypeScript sait que `topic` est défini (c'est la condition
de `stickyCannotServe`). S'il ne le déduit pas, écrire `topic!` n'est pas permis par le lint :
remonter la condition en `if (topic && stickyCannotServe)`.

Passer `const KNOWN_AGENT_IDS` en `export const KNOWN_AGENT_IDS`.

- [ ] **Step 4 : vérifier**

Run : `npx vitest run tests/unit/notification tests/unit/handlers`
Expected : PASS, **sans modifier aucun test de routage existant** (spec §10).

- [ ] **Step 5 : commit**

```bash
git add src/features/notification/domain/services/agent-routing.ts tests/unit/notification/explain-route.test.ts
git commit -m "feat(routage): explainRoute rend le palier et l'outil exigé ; routeToAgent en dérive

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2 : contexte de tour et échecs de maillon

**Files :**
- Create : `src/shared/observability/turn-recorder.ts`
- Create : `src/shared/observability/link-failure.ts`
- Modify : `src/shared/llm/model-fallback.ts` (`withChainFailureLogging`)
- Test : `tests/unit/shared/turn-recorder.test.ts`, `tests/unit/shared/link-failure.test.ts`

**Interfaces :**
- Produces (`turn-recorder.ts`) :
  ```ts
  export type FailedLinkKind = 'quota' | 'schema' | 'timeout' | 'other';
  export type ToolOutcome = 'ok' | 'threw' | 'denied';
  export interface FailedLink { readonly link: string; readonly status: number | null; readonly kind: FailedLinkKind }
  export interface ToolSpan { readonly tool: string; readonly durationMs: number; readonly outcome: ToolOutcome }
  export interface TurnSnapshot { readonly failedLinks: readonly FailedLink[]; readonly toolSpans: readonly ToolSpan[] }
  export function runInTurn<T>(fn: () => Promise<T>): Promise<{ value: T; turn: TurnSnapshot }>;
  export function turnOfError(error: unknown): TurnSnapshot | null;
  export function recordFailedLink(entry: FailedLink): void;
  export function recordToolSpan(entry: ToolSpan): void;
  export function threadKey(conversationId: string): string;
  ```
- Produces (`link-failure.ts`) :
  `export function classifyLinkFailure(error: unknown): { status: number | null; kind: FailedLinkKind }`

La spec nomme `snapshotTurn` : l'instantané est rendu par `runInTurn` (succès) et par
`turnOfError` (échec). Un seul point d'ouverture évite un instantané lu hors de son tour.

- [ ] **Step 1 : écrire les tests qui échouent**

`tests/unit/shared/turn-recorder.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import {
  recordFailedLink,
  recordToolSpan,
  runInTurn,
  threadKey,
  turnOfError,
} from '../../../src/shared/observability/turn-recorder';

describe('turn-recorder', () => {
  it('hors tour, les enregistreurs ne font rien et ne lèvent pas', () => {
    expect(() => recordFailedLink({ link: 'groq', status: 429, kind: 'quota' })).not.toThrow();
    expect(() => recordToolSpan({ tool: 'x', durationMs: 1, outcome: 'ok' })).not.toThrow();
  });

  it('rend ce qui a été enregistré pendant le tour', async () => {
    const { value, turn } = await runInTurn(async () => {
      recordFailedLink({ link: 'groq', status: 429, kind: 'quota' });
      await Promise.resolve();
      recordToolSpan({ tool: 'findPersonByName', durationMs: 12, outcome: 'ok' });
      return 'réponse';
    });
    expect(value).toBe('réponse');
    expect(turn.failedLinks).toEqual([{ link: 'groq', status: 429, kind: 'quota' }]);
    expect(turn.toolSpans).toEqual([{ tool: 'findPersonByName', durationMs: 12, outcome: 'ok' }]);
  });

  it('deux tours entrelacés ne mélangent rien', async () => {
    const tick = () => new Promise((r) => setTimeout(r, 1));
    const [a, b] = await Promise.all([
      runInTurn(async () => {
        await tick();
        recordToolSpan({ tool: 'a', durationMs: 1, outcome: 'ok' });
        await tick();
      }),
      runInTurn(async () => {
        recordToolSpan({ tool: 'b', durationMs: 1, outcome: 'ok' });
        await tick();
        recordToolSpan({ tool: 'b', durationMs: 2, outcome: 'threw' });
      }),
    ]);
    expect(a.turn.toolSpans.map((s) => s.tool)).toEqual(['a']);
    expect(b.turn.toolSpans.map((s) => s.tool)).toEqual(['b', 'b']);
  });

  it('un tour en échec garde son instantané sur l’erreur, relancée telle quelle', async () => {
    const boom = new Error('quota');
    await expect(
      runInTurn(async () => {
        recordFailedLink({ link: 'mistral', status: 429, kind: 'quota' });
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(turnOfError(boom)?.failedLinks).toHaveLength(1);
    expect(turnOfError(new Error('autre'))).toBeNull();
    expect(turnOfError('pas un objet')).toBeNull();
  });

  it('threadKey : 10 caractères hexadécimaux, stable, sans la clé en clair', () => {
    const key = threadKey('D0MOCKDM01');
    expect(key).toMatch(/^[0-9a-f]{10}$/);
    expect(threadKey('D0MOCKDM01')).toBe(key);
    expect(threadKey('C1:1700000000.1')).not.toBe(key);
  });
});
```

`tests/unit/shared/link-failure.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import { classifyLinkFailure } from '../../../src/shared/observability/link-failure';

const withStatus = (statusCode: number, message = 'x') =>
  Object.assign(new Error(message), { statusCode });

describe('classifyLinkFailure', () => {
  it.each([
    [withStatus(429), 429, 'quota'],
    [withStatus(503, 'RESOURCE_EXHAUSTED: quota'), 503, 'quota'],
    [new Error('Rate limit reached for tokens per day'), null, 'quota'],
    [withStatus(400), 400, 'schema'],
    [withStatus(422), 422, 'schema'],
    [Object.assign(new Error('aborted'), { name: 'AbortError' }), null, 'timeout'],
    [new Error('request timed out'), null, 'timeout'],
    [withStatus(500), 500, 'other'],
    ['chaîne', null, 'other'],
  ])('%s → %s / %s', (error, status, kind) => {
    expect(classifyLinkFailure(error)).toEqual({ status, kind });
  });

  it('lit le statut sur la cause quand l’erreur l’enveloppe', () => {
    const wrapped = Object.assign(new Error('retry'), { cause: withStatus(429) });
    expect(classifyLinkFailure(wrapped)).toEqual({ status: 429, kind: 'quota' });
  });
});
```

Et ajouter au test existant de la chaîne (`grep -rln withChainFailureLogging tests/unit`, le
compléter ; à défaut créer `tests/unit/shared/chain-failure-recording.test.ts`) :

```ts
import { describe, it, expect } from 'vitest';

import { withChainFailureLogging } from '../../../src/shared/llm/model-fallback';
import { runInTurn } from '../../../src/shared/observability/turn-recorder';

describe('withChainFailureLogging → failedLinks', () => {
  it('un 429 sur Groq pousse une entrée quota, sans message', async () => {
    const failing = {
      doGenerate: async () => {
        throw Object.assign(new Error('Rate limit: prompt « secret »'), { statusCode: 429 });
      },
    };
    const model = withChainFailureLogging(failing, {
      chainId: 'groq/openai/gpt-oss-120b',
      provider: 'groq',
      modelId: 'openai/gpt-oss-120b',
    });
    const outcome = await runInTurn(async () => {
      await model.doGenerate().catch(() => undefined);
      return 'servi par le maillon suivant';
    });
    expect(outcome.turn.failedLinks).toEqual([{ link: 'groq', status: 429, kind: 'quota' }]);
    expect(JSON.stringify(outcome.turn)).not.toContain('secret');
  });
});
```

- [ ] **Step 2 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/shared/turn-recorder.test.ts tests/unit/shared/link-failure.test.ts tests/unit/shared/chain-failure-recording.test.ts`
Expected : FAIL, modules introuvables.

- [ ] **Step 3 : implémenter**

`src/shared/observability/turn-recorder.ts` :

```ts
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';

export type FailedLinkKind = 'quota' | 'schema' | 'timeout' | 'other';
export type ToolOutcome = 'ok' | 'threw' | 'denied';

export interface FailedLink {
  readonly link: string;
  readonly status: number | null;
  readonly kind: FailedLinkKind;
}

export interface ToolSpan {
  readonly tool: string;
  readonly durationMs: number;
  readonly outcome: ToolOutcome;
}

export interface TurnSnapshot {
  readonly failedLinks: readonly FailedLink[];
  readonly toolSpans: readonly ToolSpan[];
}

interface TurnState {
  failedLinks: FailedLink[];
  toolSpans: ToolSpan[];
}

const storage = new AsyncLocalStorage<TurnState>();
const snapshotsOfErrors = new WeakMap<object, TurnSnapshot>();

function freeze(state: TurnState): TurnSnapshot {
  return { failedLinks: [...state.failedLinks], toolSpans: [...state.toolSpans] };
}

export async function runInTurn<T>(fn: () => Promise<T>): Promise<{ value: T; turn: TurnSnapshot }> {
  const state: TurnState = { failedLinks: [], toolSpans: [] };
  try {
    const value = await storage.run(state, fn);
    return { value, turn: freeze(state) };
  } catch (error) {
    if (typeof error === 'object' && error !== null) {
      snapshotsOfErrors.set(error, freeze(state));
    }
    throw error;
  }
}

export function turnOfError(error: unknown): TurnSnapshot | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  return snapshotsOfErrors.get(error) ?? null;
}

export function recordFailedLink(entry: FailedLink): void {
  storage.getStore()?.failedLinks.push(entry);
}

export function recordToolSpan(entry: ToolSpan): void {
  storage.getStore()?.toolSpans.push(entry);
}

export function threadKey(conversationId: string): string {
  return createHash('sha256').update(conversationId).digest('hex').slice(0, 10);
}
```

`src/shared/observability/link-failure.ts` :

```ts
import { errorMessage } from '../errors';
import type { FailedLinkKind } from './turn-recorder';

const QUOTA = /quota|rate.?limit|resource_exhausted|tokens per (?:day|minute)/i;
const TIMEOUT = /time(?:d)? ?out/i;

function statusOf(error: unknown): number | null {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && typeof current === 'object' && current !== null; depth += 1) {
    const code = (current as { statusCode?: unknown }).statusCode;
    if (typeof code === 'number') {
      return code;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

export function classifyLinkFailure(error: unknown): { status: number | null; kind: FailedLinkKind } {
  const status = statusOf(error);
  const message = typeof error === 'object' && error !== null ? errorMessage(error) : '';
  const name = error instanceof Error ? error.name : '';
  if (status === 429 || QUOTA.test(message)) {
    return { status, kind: 'quota' };
  }
  if (status === 400 || status === 422) {
    return { status, kind: 'schema' };
  }
  if (name === 'AbortError' || name === 'TimeoutError' || TIMEOUT.test(message)) {
    return { status, kind: 'timeout' };
  }
  return { status, kind: 'other' };
}
```

Le message n'est lu que pour **classer** ; il n'est ni stocké ni rendu.

Dans `withChainFailureLogging`, ajouter dans le `.catch`, avant `throw error;` :

```ts
            recordFailedLink({ link: meta.provider, ...classifyLinkFailure(error) });
```

et les imports :

```ts
import { recordFailedLink } from '../observability/turn-recorder';
import { classifyLinkFailure } from '../observability/link-failure';
```

`meta.provider` vaut déjà `groq`, `google` ou `mistral` : c'est le vocabulaire de `servedLink`.

- [ ] **Step 4 : vérifier**

Run : `npx vitest run tests/unit/shared tests/unit/quality/architecture.test.ts`
Expected : PASS.

- [ ] **Step 5 : commit**

```bash
git add src/shared/observability src/shared/llm/model-fallback.ts tests/unit/shared/turn-recorder.test.ts tests/unit/shared/link-failure.test.ts tests/unit/shared/chain-failure-recording.test.ts
git commit -m "feat(observabilité): contexte de tour ; chaque maillon en échec est noté (quota, schéma, délai), sans message

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3 : durée et issue de chaque outil

**Files :**
- Create : `src/shared/observability/tool-timing.ts`
- Modify : `src/mastra/agent-tools.ts` (`return { … }` de `buildAgentTools`)
- Test : `tests/unit/shared/tool-timing.test.ts`

**Interfaces :**
- Consumes : `recordToolSpan`, `runInTurn` (tâche 2).
- Produces :
  ```ts
  export function withToolTiming<T extends object>(name: string, tool: T): T;
  export function timeTools<T extends Record<string, object>>(tools: T): T;
  export function isTimed(tool: unknown): boolean;
  export function isDenial(result: unknown): boolean;
  ```

`denied` est reconnu sur la forme de refus que les outils rendent déjà : un champ `reason` de
premier niveau valant `not_authorized` (`getEmployeeProfile`, `generateDocument`,
`scheduleReminder`, `getNotificationHistory`, `sendNotification`, `updateOnboardingStatus`),
`forbidden` (`inviteToChannel`, `scheduleCandidateInterview`) ou `requester_denied` (outils de
la feature `knowledge`). **Avant d'écrire**, relire ces sites
(`grep -rn "not_authorized\|forbidden\|requester_denied" src/features/*/application/tools`) et
vérifier que `reason` est bien au premier niveau du résultat. Si un outil l'imbrique, l'ajouter
au test de `isDenial` et lire ce chemin.

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  isDenial,
  isTimed,
  timeTools,
  withToolTiming,
} from '../../../src/shared/observability/tool-timing';
import { runInTurn } from '../../../src/shared/observability/turn-recorder';

class FakeTool {
  constructor(
    readonly id: string,
    readonly execute: (input: unknown, ctx?: unknown) => Promise<unknown>,
  ) {}
}

describe('withToolTiming', () => {
  it('ok : rend le résultat, note la durée, ni argument ni résultat', async () => {
    const tool = withToolTiming('findPersonByName', new FakeTool('findPersonByName', async () => ({ name: 'Awa' })));
    const { value, turn } = await runInTurn(() => tool.execute({ name: 'secret' }));
    expect(value).toEqual({ name: 'Awa' });
    expect(turn.toolSpans).toHaveLength(1);
    expect(turn.toolSpans[0]).toMatchObject({ tool: 'findPersonByName', outcome: 'ok' });
    expect(JSON.stringify(turn)).not.toMatch(/secret|Awa/);
  });

  it('threw : relance l’erreur d’origine, identique', async () => {
    const boom = new Error('panne');
    const tool = withToolTiming('sendNotification', new FakeTool('sendNotification', async () => {
      throw boom;
    }));
    const outcome = runInTurn(() => tool.execute({}));
    await expect(outcome).rejects.toBe(boom);
  });

  it('denied : reconnu sur la forme de refus des outils', async () => {
    const tool = withToolTiming('getEmployeeProfile', new FakeTool('getEmployeeProfile', async () => ({
      found: false,
      reason: 'not_authorized',
    })));
    const { turn } = await runInTurn(() => tool.execute({}));
    expect(turn.toolSpans[0]?.outcome).toBe('denied');
  });

  it('garde le prototype et les autres propriétés de l’outil', () => {
    const tool = withToolTiming('x', new FakeTool('x', async () => null));
    expect(tool).toBeInstanceOf(FakeTool);
    expect(tool.id).toBe('x');
    expect(isTimed(tool)).toBe(true);
  });

  it('isDenial', () => {
    expect(isDenial({ reason: 'forbidden' })).toBe(true);
    expect(isDenial({ reason: 'requester_denied' })).toBe(true);
    expect(isDenial({ reason: 'no_match' })).toBe(false);
    expect(isDenial(null)).toBe(false);
  });

  it('timeTools enveloppe chaque entrée', () => {
    const tools = timeTools({ a: new FakeTool('a', async () => 1), b: new FakeTool('b', async () => 2) });
    expect(Object.values(tools).every(isTimed)).toBe(true);
  });

  it('tous les outils du registre sont enveloppés', () => {
    const source = readFileSync('src/mastra/agent-tools.ts', 'utf8');
    expect(source).toMatch(/return timeTools\(\{/);
  });
});
```

Le dernier test lit le source, comme `tests/unit/quality/agent-wiring-is-derived.test.ts` : le
registre réel ne se construit pas sans base. Il garantit que **tout** ce que `buildAgentTools`
rend passe par `timeTools`, donc qu'un outil ajouté plus tard l'est aussi.

- [ ] **Step 2 : vérifier qu'il échoue**

Run : `npx vitest run tests/unit/shared/tool-timing.test.ts`
Expected : FAIL, module introuvable.

- [ ] **Step 3 : implémenter**

`src/shared/observability/tool-timing.ts` :

```ts
import { recordToolSpan, type ToolOutcome } from './turn-recorder';

const TIMED = Symbol.for('kisso.observability.toolTiming');
const DENIAL_REASONS: ReadonlySet<string> = new Set([
  'not_authorized',
  'forbidden',
  'requester_denied',
]);

type Execute = (...args: unknown[]) => unknown;

export function isDenial(result: unknown): boolean {
  if (typeof result !== 'object' || result === null) {
    return false;
  }
  const reason = (result as { reason?: unknown }).reason;
  return typeof reason === 'string' && DENIAL_REASONS.has(reason);
}

export function isTimed(tool: unknown): boolean {
  return typeof tool === 'object' && tool !== null && TIMED in tool;
}

export function withToolTiming<T extends object>(name: string, tool: T): T {
  const execute = (tool as { execute?: unknown }).execute;
  if (typeof execute !== 'function' || isTimed(tool)) {
    return tool;
  }
  const timed = Object.assign(Object.create(Object.getPrototypeOf(tool) as object) as T, tool);
  const run = execute as Execute;
  Object.assign(timed, {
    [TIMED]: true,
    execute: async (...args: unknown[]) => {
      const startedAt = Date.now();
      let outcome: ToolOutcome = 'threw';
      try {
        const result = await run.apply(tool, args);
        outcome = isDenial(result) ? 'denied' : 'ok';
        return result;
      } finally {
        recordToolSpan({ tool: name, durationMs: Date.now() - startedAt, outcome });
      }
    },
  });
  return timed;
}

export function timeTools<T extends Record<string, object>>(tools: T): T {
  return Object.fromEntries(
    Object.entries(tools).map(([name, tool]) => [name, withToolTiming(name, tool)]),
  ) as T;
}
```

Dans `src/mastra/agent-tools.ts`, remplacer `return {` par `return timeTools({` et la fin
`};` de ce bloc par `});`, puis importer :

```ts
import { timeTools } from '../shared/observability/tool-timing';
```

- [ ] **Step 4 : vérifier**

Run : `npm run typecheck && npx vitest run tests/unit/shared tests/unit/tools tests/unit/agents tests/unit/quality`
Expected : PASS. Si un test d'agent compare l'outil par identité (`toBe`) à celui de
`buildAgentTools`, il compare deux objets du même registre : il doit rester vert. S'il compare à
une fabrique appelée séparément, le corriger pour comparer `id` et `description`.

- [ ] **Step 5 : vérifier en vrai que Mastra exécute l'outil enveloppé**

Run : `npx vitest run tests/integration -t "tool" --config vitest.config.integration.ts` n'est
**pas** requis (quota). À la place, lancer le test d'intégration local sans réseau qui construit
un `Agent` sur `MockLanguageModelV3` s'il existe (`grep -rln MockLanguageModel tests`). À défaut,
la vérification a lieu à la tâche 13 (sonde de production : `toolSpans` non vide).

- [ ] **Step 6 : commit**

```bash
git add src/shared/observability/tool-timing.ts src/mastra/agent-tools.ts tests/unit/shared/tool-timing.test.ts
git commit -m "feat(observabilité): chaque outil est chronométré (ok, levé, refusé), sans argument ni résultat

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4 : `countUngroundedEntities`

**Files :**
- Create : `src/shared/observability/ungrounded-entities.ts`
- Test : `tests/unit/shared/ungrounded-entities.test.ts`

**Interfaces :**
- Produces :
  ```ts
  export function countUngroundedEntities(
    answer: string,
    toolResultsText: string | null,
  ): { checked: number; missing: number };
  ```

Règles (spec §3.2) : on extrait de la réponse les emails, les dates (françaises et ISO), les
nombres d'au moins deux chiffres et les jetons de canal `<#C…>`. On compte ceux qui
n'apparaissent dans aucun résultat d'outil du tour. **Pas de noms propres.** Sans résultat
d'outil, `{ checked: 0, missing: 0 }`. Une date française est ancrée si le résultat porte la même
forme **ou** la même date en ISO (`-MM-JJ`) : les outils rendent de l'ISO, et sans cette règle
chaque date serait « non ancrée ».

- [ ] **Step 1 : écrire le test qui échoue (corpus à deux colonnes)**

```ts
import { describe, it, expect } from 'vitest';

import { countUngroundedEntities } from '../../../src/shared/observability/ungrounded-entities';

const TOOL = JSON.stringify([
  { email: 'awa.traore@kisso.com', startDate: '2026-08-24', channel: 'C0BMLKC4S5T', count: 31 },
]);

describe('countUngroundedEntities', () => {
  it.each([
    'Son adresse est awa.traore@kisso.com.',
    'Elle commence le 24 août.',
    'Elle commence le lundi 24 août 2026.',
    'Elle commence le 2026-08-24.',
    'J’ai lu 31 messages.',
    'Voir <#C0BMLKC4S5T|kisso-hq>.',
  ])('ancrée : %s', (answer) => {
    const result = countUngroundedEntities(answer, TOOL);
    expect(result.checked).toBeGreaterThan(0);
    expect(result.missing).toBe(0);
  });

  it.each([
    'Son adresse est awa@kisso.com.',
    'Elle commence le 25 août.',
    'Elle commence le 2026-09-01.',
    'J’ai lu 45 messages.',
    'Voir <#C0OTHER123|random>.',
  ])('non ancrée : %s', (answer) => {
    expect(countUngroundedEntities(answer, TOOL).missing).toBe(1);
  });

  it('ne compte pas les chiffres isolés ni les morceaux de date ou d’email', () => {
    const result = countUngroundedEntities('Le 24 août, 3 personnes : awa.traore@kisso.com', TOOL);
    expect(result).toEqual({ checked: 2, missing: 0 });
  });

  it('un tour sans outil n’est pas contrôlé', () => {
    expect(countUngroundedEntities('Le 25 août, 45 messages.', null)).toEqual({ checked: 0, missing: 0 });
  });

  it('les accents et la casse ne cassent pas la correspondance', () => {
    const tool = JSON.stringify({ when: '1er décembre' });
    expect(countUngroundedEntities('Le 1er Decembre.', tool)).toEqual({ checked: 1, missing: 0 });
  });
});
```

- [ ] **Step 2 : vérifier qu'il échoue**

Run : `npx vitest run tests/unit/shared/ungrounded-entities.test.ts`
Expected : FAIL, module introuvable.

- [ ] **Step 3 : implémenter**

```ts
const MONTHS: readonly string[] = [
  'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre',
];

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
const ISO_DATE = /(?<![\p{L}\p{N}])\d{4}-\d{2}-\d{2}(?![\p{L}\p{N}])/gu;
const FRENCH_DATE = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d{1,2})(?:er)?\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?(?![\\p{L}])`,
  'gu',
);
const CHANNEL = /<#(C[A-Z0-9]+)(?:\|[^>]*)?>/gu;
const NUMBER = /(?<![\p{L}\p{N}])\d{2,}(?![\p{L}\p{N}])/gu;

interface Entity {
  readonly forms: readonly string[];
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function take(text: string, pattern: RegExp, toEntity: (m: RegExpMatchArray) => Entity) {
  const entities = [...text.matchAll(pattern)].map(toEntity);
  return { entities, rest: text.replace(pattern, ' ') };
}

function extract(answer: string): Entity[] {
  let rest = fold(answer);
  const found: Entity[] = [];
  const steps: [RegExp, (m: RegExpMatchArray) => Entity][] = [
    [EMAIL, (m) => ({ forms: [m[0]] })],
    [CHANNEL, (m) => ({ forms: [fold(m[1] ?? '')] })],
    [ISO_DATE, (m) => ({ forms: [m[0]] })],
    [
      FRENCH_DATE,
      (m) => {
        const day = (m[1] ?? '').padStart(2, '0');
        const month = String(MONTHS.indexOf(m[2] ?? '') + 1).padStart(2, '0');
        return { forms: [m[0].trim(), `-${month}-${day}`] };
      },
    ],
    [NUMBER, (m) => ({ forms: [m[0]] })],
  ];
  for (const [pattern, toEntity] of steps) {
    const step = take(rest, pattern, toEntity);
    found.push(...step.entities);
    rest = step.rest;
  }
  return found;
}

export function countUngroundedEntities(
  answer: string,
  toolResultsText: string | null,
): { checked: number; missing: number } {
  if (!toolResultsText) {
    return { checked: 0, missing: 0 };
  }
  const evidence = fold(toolResultsText);
  const entities = extract(answer);
  const missing = entities.filter((e) => !e.forms.some((form) => evidence.includes(form))).length;
  return { checked: entities.length, missing };
}
```

Le motif des jetons de canal travaille sur le texte **plié** : l'identifiant de canal est en
majuscules, d'où `fold(m[1])` pour comparer au texte d'outil plié. Si le pliage gêne le motif
`<#C…>` (`C` devenu `c`), écrire `CHANNEL` en `/<#(c[a-z0-9]+)(?:\|[^>]*)?>/gu` : le test le
dira.

- [ ] **Step 4 : vérifier**

Run : `npx vitest run tests/unit/shared/ungrounded-entities.test.ts && npm run lint`
Expected : PASS. Si `security/detect-non-literal-regexp` signale `FRENCH_DATE`, ajouter au-dessus
la directive `// eslint-disable-next-line security/detect-non-literal-regexp`, déjà employée par
`matchesKeyword` (c'est une directive, pas un commentaire : la garde des commentaires
l'accepte).

- [ ] **Step 5 : commit**

```bash
git add src/shared/observability/ungrounded-entities.ts tests/unit/shared/ungrounded-entities.test.ts
git commit -m "feat(observabilité): contrôle à zéro token des emails, dates, nombres et canaux non ancrés

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5 : les nouveaux champs de `AGENT_RUN`

**Files :**
- Create : `src/features/notification/infrastructure/handlers/agent-model-call.ts`
- Modify : `…/handlers/agent-pipeline.ts`, `agent-run-audit.ts`, `agent-turn-epilogue.ts`,
  `agent-run-logs.ts`, `handler-internals.ts` (`AgentTurnState`), `slack-events.handler.ts`
  (`runAgentPipeline`, appel de `auditFailedRun`)
- Test : `tests/unit/notification/agent-run-observability.test.ts` (existant, à compléter)

**Interfaces :**
- Consumes : `explainRoute`, `RouteExplanation` (tâche 1) ; `runInTurn`, `turnOfError`,
  `threadKey`, `TurnSnapshot` (tâche 2) ; `countUngroundedEntities` (tâche 4).
- Produces (`agent-run-audit.ts`) :
  ```ts
  export interface ObservedTurn {
    readonly route: RouteExplanation | null;
    readonly threadKey: string;
    readonly turn: TurnSnapshot | null;
    readonly cachedInputTokens: number | null;
    readonly ungrounded: { readonly checked: number; readonly missing: number };
    readonly surface: 'dm' | 'channel';
    readonly accessLevel: string | null;
  }
  ```
  `describeAgentRun(run)` accepte `observed?: ObservedTurn` et écrit, s'il est présent :
  `route: { tier, requiredTool } | null`, `threadKey`, `failedLinks`, `toolSpans`,
  `cachedInputTokens`, `ungrounded`, `surface`, `accessLevel`. **`threadKey` présent ⇔ ligne
  de l'étape 2** : la lecture s'en sert pour distinguer « non mesuré » de « zéro ».
- Produces (`agent-run-logs.ts`) :
  `readCachedInputTokens(response: unknown): number | null`,
  `readToolResultsText(response: unknown): string | null`.

`surface` et `accessLevel` ne figurent pas dans le tableau §3.2 de la spec, mais le filtre
`surface` (§6) et la répartition « manager ou non » (§5, onglet Routage) en ont besoin. Ce sont
deux faits déjà connus du tour, sans contenu. `accessLevel = 'full'` désigne le manager, ce que
la spec a accepté en demandant cette répartition.

- [ ] **Step 1 : écrire les tests qui échouent**

Ajouter à `tests/unit/notification/agent-run-observability.test.ts` :

```ts
import {
  describeAgentRun,
  type ObservedTurn,
} from '../../../src/features/notification/infrastructure/handlers/agent-run-audit';
import {
  readCachedInputTokens,
  readToolResultsText,
} from '../../../src/features/notification/infrastructure/handlers/agent-run-logs';

const OBSERVED: ObservedTurn = {
  route: { agentId: 'knowledgeAgent', tier: 'topic', requiredTool: 'findExpertise' },
  threadKey: 'a1b2c3d4e5',
  turn: {
    failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
    toolSpans: [{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }],
  },
  cachedInputTokens: 1024,
  ungrounded: { checked: 2, missing: 1 },
  surface: 'dm',
  accessLevel: 'readonly',
};

const BASE = {
  toolCalls: ['findExpertise'],
  durationMs: 5000,
  steps: 2,
  inputTokens: 3000,
  unsupportedClaim: null,
  deliveryPromise: null,
  truncated: false,
  redacted: 0,
};

describe('describeAgentRun — étape 2', () => {
  it('écrit les faits observés, sans l’agent en double ni aucun texte', () => {
    const { details } = describeAgentRun({ ...BASE, observed: OBSERVED });
    expect(details).toMatchObject({
      route: { tier: 'topic', requiredTool: 'findExpertise' },
      threadKey: 'a1b2c3d4e5',
      failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
      toolSpans: [{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }],
      cachedInputTokens: 1024,
      ungrounded: { checked: 2, missing: 1 },
      surface: 'dm',
      accessLevel: 'readonly',
    });
    expect(Object.keys(details)).not.toEqual(
      expect.arrayContaining(['text', 'content', 'body', 'prompt', 'email', 'user']),
    );
  });

  it('sans observation, aucune clé de l’étape 2 n’apparaît (ligne ancienne)', () => {
    const { details } = describeAgentRun(BASE);
    expect(details).not.toHaveProperty('threadKey');
  });
});

describe('lecteurs de réponse', () => {
  it('cachedInputTokens : forme v5, forme v6, absent', () => {
    expect(readCachedInputTokens({ usage: { cachedInputTokens: 10 } })).toBe(10);
    expect(readCachedInputTokens({ usage: { inputTokenDetails: { cacheReadTokens: 7 } } })).toBe(7);
    expect(readCachedInputTokens({ usage: {} })).toBeNull();
  });

  it('readToolResultsText : résultats du tour, ou null sans outil', () => {
    expect(readToolResultsText({ toolResults: [{ result: { a: 1 } }] })).toContain('"a":1');
    expect(readToolResultsText({ steps: [{ toolResults: [{ result: 'x' }] }] })).toContain('x');
    expect(readToolResultsText({ toolResults: [], steps: [] })).toBeNull();
  });
});
```

Et un test de bout en bout du handler, dans le même fichier, avec le harnais existant :

```ts
import { makeSlackHandler, makeGeneratingMastra } from '../../helpers/slack-handler';

it('un tour réel écrit route, threadKey, surface et ungrounded dans AGENT_RUN', async () => {
  const entries: { action: string; details?: Record<string, unknown> }[] = [];
  const { mastra } = makeGeneratingMastra('Voilà.');
  const harness = makeSlackHandler({
    mastra,
    auditSink: async (entry) => {
      entries.push(entry);
    },
  });
  await harness.handler.handleMessage({
    type: 'message',
    user: 'U0BJBDGTJUD',
    text: 'génère le guide en PDF',
    channel: 'D0MOCKDM01',
    channel_type: 'im',
    ts: '1700000000.001400',
  });
  await new Promise((r) => setTimeout(r, 0));
  const run = entries.find((e) => e.action === 'AGENT_RUN');
  expect(run?.details).toMatchObject({
    route: { tier: 'topic', requiredTool: 'generateDocument' },
    surface: 'dm',
    ungrounded: { checked: 0, missing: 0 },
    failedLinks: [],
    toolSpans: [],
  });
  expect(run?.details?.threadKey).toMatch(/^[0-9a-f]{10}$/);
});
```

Si `makeGeneratingMastra` rend un `generate` dont la promesse n'est pas rejouée dans le tour,
`failedLinks` et `toolSpans` valent `[]` : c'est le comportement attendu, rien n'a échoué.

- [ ] **Step 2 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/notification/agent-run-observability.test.ts`
Expected : FAIL (`ObservedTurn` absent, `readCachedInputTokens` absent).

- [ ] **Step 3 : lecteurs de réponse**

Ajouter à `agent-run-logs.ts` :

```ts
export function readCachedInputTokens(response: unknown): number | null {
  const usage = (
    response as {
      usage?: { cachedInputTokens?: unknown; inputTokenDetails?: { cacheReadTokens?: unknown } };
    }
  ).usage;
  const cached = usage?.cachedInputTokens ?? usage?.inputTokenDetails?.cacheReadTokens;
  return typeof cached === 'number' ? cached : null;
}

export function readToolResultsText(response: unknown): string | null {
  const trace = response as { toolResults?: unknown; steps?: unknown } | undefined;
  const steps = Array.isArray(trace?.steps) ? trace.steps : [];
  const results = [
    trace?.toolResults,
    ...steps.map((step) => (step as { toolResults?: unknown } | null)?.toolResults),
  ].filter((value) => Array.isArray(value) && value.length > 0);
  if (results.length === 0) {
    return null;
  }
  try {
    return JSON.stringify(results);
  } catch {
    return null;
  }
}
```

- [ ] **Step 4 : `describeAgentRun` et `auditFailedRun`**

Dans `agent-run-audit.ts`, ajouter l'interface `ObservedTurn` (ci-dessus), les imports

```ts
import type { RouteExplanation } from '../../domain/services/agent-routing';
import { turnOfError, type TurnSnapshot } from '../../../../shared/observability/turn-recorder';
```

puis :

```ts
function observedDetails(observed: ObservedTurn): Record<string, unknown> {
  return {
    route: observed.route
      ? { tier: observed.route.tier, requiredTool: observed.route.requiredTool }
      : null,
    threadKey: observed.threadKey,
    failedLinks: observed.turn?.failedLinks ?? [],
    toolSpans: observed.turn?.toolSpans ?? [],
    cachedInputTokens: observed.cachedInputTokens,
    ungrounded: observed.ungrounded,
    surface: observed.surface,
    accessLevel: observed.accessLevel,
  };
}
```

Ajouter `observed?: ObservedTurn;` au paramètre de `describeAgentRun` et, à la fin de l'objet
`details`, `...(run.observed ? observedDetails(run.observed) : {}),`.

Dans `auditFailedRun`, remplacer `details: { phase: …, durationMs: …, blocked }` par :

```ts
    details: {
      phase: run.phase,
      durationMs: Date.now() - run.startedAt,
      blocked,
      ...(turnOfError(run.error)
        ? {
            failedLinks: turnOfError(run.error)!.failedLinks,
            toolSpans: turnOfError(run.error)!.toolSpans,
          }
        : {}),
    },
```

(Si le lint refuse `!`, lire `const turn = turnOfError(run.error);` en tête de fonction.)

Une exécution en échec porte ses maillons tombés : c'est là que « tous les maillons ont
échoué » se voit. Elle ne porte pas `threadKey` : elle reste hors des signaux de qualité.

- [ ] **Step 5 : l'appel du modèle dans un tour**

`runAgentTurn` frôle la limite de 100 lignes : l'appel sort dans un fichier à lui.
`src/features/notification/infrastructure/handlers/agent-model-call.ts` :

```ts
import { runInTurn } from '../../../../shared/observability/turn-recorder';
import type { AgentTurnState } from './handler-internals';

export async function callAgentModel<R>(
  state: AgentTurnState,
  generate: () => Promise<R>,
): Promise<R> {
  state.modelStartedAt = Date.now();
  const { value, turn } = await runInTurn(generate);
  state.modelEndedAt = Date.now();
  state.turn = turn;
  return value;
}
```

Dans `handler-internals.ts`, ajouter à `AgentTurnState` :

```ts
  route?: RouteExplanation | null;
  turn?: TurnSnapshot;
```

(imports de type depuis `../../domain/services/agent-routing` et
`../../../../shared/observability/turn-recorder`).

Dans `agent-pipeline.ts`, `runAgentTurn` : remplacer

```ts
  state.modelStartedAt = Date.now();
  const response = await agent.generate(
    …,
  );
  state.modelEndedAt = Date.now();
```

par

```ts
  const response = await callAgentModel(state, () =>
    agent.generate(
      …,
    ),
  );
```

en gardant les deux arguments de `agent.generate` à l'identique.

Dans `routeAndResolve`, après `const agentId = self.routeToAgent(text, stickyAgentId);` :

```ts
  const explanation = explainRoute(text, stickyAgentId);
  state.route = explanation.agentId === agentId ? explanation : null;
```

La comparaison protège les tests qui remplacent `routeToAgent` par une doublure : on n'écrit
jamais un palier qui contredit l'agent réellement servi.

- [ ] **Step 6 : transmettre jusqu'à l'audit**

Dans `agent-turn-epilogue.ts`, ajouter `observed?: ObservedTurn;` au paramètre `run` de
`reportAgentTurn` et `observed: run.observed,` dans l'appel à `describeAgentRun`.

Dans `agent-pipeline.ts` :
- ajouter `'observed'` à la liste `Omit` de `ServedReport` ;
- donner à `reportServed` un paramètre de plus, `answer: string`, et ajouter dans l'objet
  passé à `reportAgentTurn` :

```ts
    observed: {
      route: state.route ?? null,
      threadKey: threadKey(ctx.conversationId),
      turn: state.turn ?? null,
      cachedInputTokens: readCachedInputTokens(response),
      ungrounded: countUngroundedEntities(answer, readToolResultsText(response)),
      surface: ctx.isDirectMessage ? 'dm' : 'channel',
      accessLevel: ctx.accessLevel ?? null,
    },
```

- dans `publishAnswer`, passer `answer` à `reportServed(self, ctx, state, response, answer, { … })`.

`answer` est la réponse **après** contrôle des emails : c'est ce que la personne lit.

- [ ] **Step 7 : vérifier**

Run : `npm run typecheck && npx vitest run tests/unit/notification tests/unit/handlers tests/unit/quality`
Expected : PASS, `function-length` compris.

- [ ] **Step 8 : commit**

```bash
git add src/features/notification tests/unit/notification/agent-run-observability.test.ts
git commit -m "feat(observabilité): AGENT_RUN porte le palier, le fil haché, les maillons tombés, les outils, le cache et les entités non ancrées

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6 : l'action `SHORT_CIRCUIT`

**Files :**
- Modify : `src/shared/audit-actions.ts`
- Create : `src/features/notification/infrastructure/handlers/short-circuit-audit.ts`
- Modify : `…/handlers/message-context.ts` (`runStaticReply`), `handle-message.ts`
  (`runActingShortcut`), `profile-done-check.ts` (`maybeCheckProfileDone`)
- Create : `tests/helpers/short-circuit-payloads.ts`
- Modify : `tests/unit/notification/deterministic-replies.test.ts` (importe les charges)
- Test : `tests/unit/handlers/short-circuit-audit.test.ts`

**Interfaces :**
- Produces :
  ```ts
  AUDIT_ACTIONS.shortCircuit = 'SHORT_CIRCUIT'
  export function auditShortCircuit(
    self: Pick<SlackHandlerInternals, 'audit'>,
    entry: { kind: string; user?: string; isDirectMessage: boolean; messageTs?: string },
  ): void;
  ```
  `resourceType: 'ShortCircuit'`, `resourceId: kind` (le `name` de l'entrée de
  `DETERMINISTIC_REPLIES`), `details: { isDm, durationMs }`, avec
  `durationMs = Date.now() - ts×1000` si `messageTs` est connu, sinon `null`.

- [ ] **Step 1 : extraire les charges d'essai**

Créer `tests/helpers/short-circuit-payloads.ts` en **déplaçant** l'objet `payloads` de
`tests/unit/notification/deterministic-replies.test.ts` (test « DÉRIVE le rationnement de la
table »), commentaires compris :

```ts
import { FILE_SHARE_SUBTYPE } from '../../src/features/notification/domain/services/deterministic-replies';

export interface ShortCircuitPayload {
  readonly text: string;
  readonly subtype?: string;
  readonly isDirectMessage?: boolean;
}

export const SHORT_CIRCUIT_PAYLOADS: Readonly<Record<string, ShortCircuitPayload>> = {
  bare_greeting: { text: 'bonjour' },
  file_attachment: { text: '', subtype: FILE_SHARE_SUBTYPE },
  no_textual_content: { text: '👍' },
  over_length: { text: 'x'.repeat(9000) },
  distress: { text: 'je ne vais pas bien du tout, je suis au bout' },
  too_many_intents: {
    text: 'résume <#C0BMLKC4S5T|kisso-hq> et rappelle-moi jeudi de le relire et génère le guide en PDF',
  },
  chain_refers_back: {
    text: 'résume <#C0BMLKC4S5T|kisso-hq> et envoie ça à recrue@exemple.com par email',
  },
  profile_done: { text: "c'est fait", isDirectMessage: true },
  erasure_request: { text: "oublie ce que je t'ai dit" },
  pin_fact: { text: 'souviens-toi que je suis basé à Lagos' },
  profile_form_request: { text: 'je veux compléter mon profil' },
  cancel_reminder: { text: 'annule le rappel de jeudi' },
};
```

Dans `deterministic-replies.test.ts`, remplacer la déclaration locale par
`const payloads = SHORT_CIRCUIT_PAYLOADS;` et l'import correspondant. Ce test vérifie déjà que
chaque entrée de la table a sa charge : la nouvelle suite hérite de cette garantie.

- [ ] **Step 2 : écrire le test qui échoue**

`tests/unit/handlers/short-circuit-audit.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import { DETERMINISTIC_REPLIES } from '../../../src/features/notification/domain/services/deterministic-replies';
import { makeSlackHandler } from '../../helpers/slack-handler';
import { SHORT_CIRCUIT_PAYLOADS } from '../../helpers/short-circuit-payloads';

type Entry = { action: string; resourceId?: string; details?: Record<string, unknown> };

async function traceOf(name: string): Promise<Entry[]> {
  const payload = SHORT_CIRCUIT_PAYLOADS[name]!;
  const entries: Entry[] = [];
  const harness = makeSlackHandler({
    auditSink: async (entry) => {
      entries.push(entry);
    },
  });
  await harness.handler.handleMessage({
    type: 'message',
    user: 'U0BJBDGTJUD',
    text: payload.text,
    ...(payload.subtype ? { subtype: payload.subtype } : {}),
    channel: 'D0MOCKDM01',
    channel_type: 'im',
    ts: '1700000000.001400',
  });
  await new Promise((r) => setTimeout(r, 0));
  return entries.filter((e) => e.action === 'SHORT_CIRCUIT');
}

describe('SHORT_CIRCUIT', () => {
  it('chaque court-circuit de la table a une charge d’essai', () => {
    expect(Object.keys(SHORT_CIRCUIT_PAYLOADS).sort()).toEqual(
      DETERMINISTIC_REPLIES.map((e) => e.name).sort(),
    );
  });

  it.each(DETERMINISTIC_REPLIES.map((e) => e.name))('%s écrit sa trace', async (name) => {
    const trace = await traceOf(name);
    expect(trace).toHaveLength(1);
    expect(trace[0]).toMatchObject({ resourceId: name, details: { isDm: true } });
    expect(Object.keys(trace[0]!.details ?? {}).sort()).toEqual(['durationMs', 'isDm']);
  });

  it('un échec d’écriture perd la trace, jamais la réponse', async () => {
    const harness = makeSlackHandler({
      auditSink: async () => {
        throw new Error('turso indisponible');
      },
    });
    await harness.handler.handleMessage({
      type: 'message',
      user: 'U0BJBDGTJUD',
      text: 'bonjour',
      channel: 'D0MOCKDM01',
      channel_type: 'im',
      ts: '1700000000.001400',
    });
    expect(harness.postedTexts().length).toBeGreaterThan(0);
  });
});
```

Le harnais rend par défaut un agent qui **lève** : un court-circuit qui partirait chez un modèle
ferait échouer son cas. Si un cas d'action (`erasure_request`, `pin_fact`, `cancel_reminder`,
`profile_done`) ne peut pas aller au bout faute de dépôt, la trace doit **quand même** être
écrite : on l'écrit au moment où le court-circuit est choisi, avant d'agir.

- [ ] **Step 3 : vérifier qu'il échoue**

Run : `npx vitest run tests/unit/handlers/short-circuit-audit.test.ts`
Expected : FAIL, aucune entrée `SHORT_CIRCUIT`.

- [ ] **Step 4 : implémenter**

`src/shared/audit-actions.ts` : ajouter `shortCircuit: 'SHORT_CIRCUIT',`.

`short-circuit-audit.ts` :

```ts
import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import { logger } from '../../../../shared/logger';
import type { SlackHandlerInternals } from './handler-internals';

function elapsedSince(messageTs: string | undefined): number | null {
  const seconds = Number(messageTs);
  return messageTs && Number.isFinite(seconds) ? Math.max(0, Date.now() - seconds * 1000) : null;
}

export function auditShortCircuit(
  self: Pick<SlackHandlerInternals, 'audit'>,
  entry: { kind: string; user?: string; isDirectMessage: boolean; messageTs?: string },
): void {
  void Promise.resolve()
    .then(() =>
      self.audit({
        action: AUDIT_ACTIONS.shortCircuit,
        actorId: entry.user ?? 'unknown',
        status: 'success',
        resourceType: 'ShortCircuit',
        resourceId: entry.kind,
        details: { isDm: entry.isDirectMessage, durationMs: elapsedSince(entry.messageTs) },
      }),
    )
    .catch((error: unknown) => {
      logger.error('Trace de court-circuit perdue', { kind: entry.kind, error });
    });
}
```

Sites d'écriture :
1. `runStaticReply` (`message-context.ts`), juste après le `logger.info` du court-circuit :
   ```ts
   auditShortCircuit(self, {
     kind: staticReply.name,
     user,
     isDirectMessage: input.isDirectMessage === true,
     messageTs: input.messageTs,
   });
   ```
2. `runActingShortcut` (`handle-message.ts`), en tête, avant le `switch` :
   ```ts
   auditShortCircuit(self, {
     kind: acting.name,
     user,
     isDirectMessage,
     messageTs: context.event.ts,
   });
   ```
3. `maybeCheckProfileDone` (`profile-done-check.ts`), après le test `acting?.action !== 'profile_done'` :
   ```ts
   auditShortCircuit(self, {
     kind: acting.name,
     user: input.user,
     isDirectMessage: input.isDirectMessage,
   });
   ```
   Ce site ne connaît pas l'horodatage Slack du message : `durationMs` y vaut `null`, et la
   documentation le dit (tâche 13).

Si un cas de la suite reste rouge, c'est qu'un court-circuit répond par un quatrième chemin :
`grep -rn "DETERMINISTIC_REPLIES\|findStaticReply\|findActingReply" src` et poser l'appel là où
la réponse est choisie. Ne pas écrire deux traces pour le même message (le test exige une seule
entrée).

- [ ] **Step 5 : vérifier**

Run : `npx vitest run tests/unit/handlers tests/unit/notification`
Expected : PASS.

- [ ] **Step 6 : commit**

```bash
git add src/shared/audit-actions.ts src/features/notification/infrastructure/handlers tests/helpers/short-circuit-payloads.ts tests/unit/handlers/short-circuit-audit.test.ts tests/unit/notification/deterministic-replies.test.ts
git commit -m "feat(observabilité): chaque court-circuit écrit une trace SHORT_CIRCUIT, hors du chemin d'acquittement

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7 : faits enrichis, lecture et filtres

**Files :**
- Modify : `src/features/observability/domain/ports/observability-facts.repository.ts`
- Modify : `src/features/observability/infrastructure/repositories/observability-fact-mappers.ts`
- Modify : `src/features/observability/infrastructure/repositories/drizzle-observability-facts.repository.ts`
- Create : `src/features/observability/domain/services/fact-filters.ts`
- Create : `tests/helpers/observability-facts.ts`
- Modify : `tests/unit/observability/observability-snapshot.test.ts`,
  `tests/unit/observability/observability-facts-repository.test.ts`
- Test : `tests/unit/observability/fact-filters.test.ts`

**Interfaces :**
- Produces (port) :
  ```ts
  export type Surface = 'dm' | 'channel';
  export interface FailedLinkFact { readonly link: string; readonly status: number | null; readonly kind: 'quota' | 'schema' | 'timeout' | 'other' }
  export interface ToolSpanFact { readonly tool: string; readonly durationMs: number; readonly outcome: 'ok' | 'threw' | 'denied' }
  export interface RunFact {
    readonly at: number;
    readonly status: string;
    readonly agentId: string | null;
    readonly durationMs: number | null;
    readonly queueMs: number | null;
    readonly firstSignalMs: number | null;
    readonly modelMs: number | null;
    readonly postMs: number | null;
    readonly servedLink: ServedLinkFact;
    readonly steps: number | null;
    readonly inputTokens: number | null;
    readonly outputTokens: number | null;
    readonly toolCalls: readonly string[] | null;
    readonly actedOn: readonly string[] | null;
    readonly unsupportedClaim: boolean;
    readonly deliveryPromise: boolean;
    readonly truncated: boolean;
    readonly redacted: number;
    readonly blocked: boolean;
    readonly stage2: boolean;
    readonly surface: Surface | null;
    readonly manager: boolean | null;
    readonly routeTier: string | null;
    readonly requiredTool: string | null;
    readonly threadKey: string | null;
    readonly cachedInputTokens: number | null;
    readonly failedLinks: readonly FailedLinkFact[] | null;
    readonly toolSpans: readonly ToolSpanFact[] | null;
    readonly ungrounded: { readonly checked: number; readonly missing: number } | null;
  }
  export interface ShortCircuitFact { readonly at: number; readonly kind: string; readonly surface: Surface | null; readonly durationMs: number | null }
  export interface RateLimitedFact { readonly at: number; readonly rule: string | null }
  export interface AuthzDeniedFact { readonly at: number; readonly surface: Surface | null }
  export interface ObservabilityFacts {
    readonly runs: readonly RunFact[];
    readonly rateLimited: readonly RateLimitedFact[];
    readonly shortCircuits: readonly ShortCircuitFact[];
    readonly authzDenied: readonly AuthzDeniedFact[];
    readonly dedup: readonly DedupFact[];
    readonly health: readonly HealthFact[];
    readonly dispatch: readonly DispatchFact[];
    readonly strandedReminders: number | null;
    readonly lastSlackEventAt: number | null;
    readonly unreadableTables: readonly string[];
    readonly unreadableDetails: number;
    readonly read: number;
    readonly truncated: boolean;
  }
  ```
  `rateLimitedAt` disparaît, remplacé par `rateLimited` (`.at` pour l'usage existant).
- Produces (`fact-filters.ts`) :
  ```ts
  export type WindowFilter = '24h' | '7d' | '14d';
  export type LinkFilter = 'all' | 'groq' | 'gemini' | 'mistral' | 'unknown';
  export type SurfaceFilter = 'all' | 'dm' | 'channel';
  export type FilterDimension = 'agent' | 'link' | 'surface';
  export interface FactFilters { readonly window: WindowFilter; readonly agent: string; readonly link: LinkFilter; readonly surface: SurfaceFilter }
  export const DEFAULT_FILTERS: FactFilters;  // { window: '7d', agent: 'all', link: 'all', surface: 'all' }
  export const WINDOW_DAYS: Readonly<Record<WindowFilter, number>>;  // 1, 7, 14
  export function parseFilters(query: Readonly<Record<string, string | undefined>>, knownAgents: readonly string[]):
    { ok: true; filters: FactFilters } | { ok: false; invalid: string };
  export function activeDimensions(filters: FactFilters): FilterDimension[];
  export function filterFacts(facts: ObservabilityFacts, filters: FactFilters): ObservabilityFacts;
  ```
  Le filtre `link=gemini` correspond au fait `servedLink = 'google'` : la page parle du modèle,
  la trace du fournisseur.
- Produces (tests) : `emptyFacts(over?)`, `runFact(over?)` dans `tests/helpers/observability-facts.ts`.

- [ ] **Step 1 : fabriques de test**

`tests/helpers/observability-facts.ts` :

```ts
import type {
  ObservabilityFacts,
  RunFact,
} from '../../src/features/observability/domain/ports/observability-facts.repository';

export const NOW = Date.UTC(2026, 10, 9, 12);
export const HOUR = 3_600_000;

export function runFact(over: Partial<RunFact> = {}): RunFact {
  return {
    at: NOW - HOUR,
    status: 'success',
    agentId: 'onboardingOrchestrator',
    durationMs: 4000,
    queueMs: 200,
    firstSignalMs: 600,
    modelMs: 3000,
    postMs: 300,
    servedLink: 'groq',
    steps: 1,
    inputTokens: 2000,
    outputTokens: 200,
    toolCalls: [],
    actedOn: [],
    unsupportedClaim: false,
    deliveryPromise: false,
    truncated: false,
    redacted: 0,
    blocked: false,
    stage2: true,
    surface: 'dm',
    manager: false,
    routeTier: 'default',
    requiredTool: null,
    threadKey: 'aaaaaaaaaa',
    cachedInputTokens: 0,
    failedLinks: [],
    toolSpans: [],
    ungrounded: { checked: 0, missing: 0 },
    ...over,
  };
}

export function emptyFacts(over: Partial<ObservabilityFacts> = {}): ObservabilityFacts {
  return {
    runs: [],
    rateLimited: [],
    shortCircuits: [],
    authzDenied: [],
    dedup: [],
    health: [],
    dispatch: [],
    strandedReminders: 0,
    lastSlackEventAt: null,
    unreadableTables: [],
    unreadableDetails: 0,
    read: 0,
    truncated: false,
    ...over,
  };
}
```

Dans `tests/unit/observability/observability-snapshot.test.ts`, remplacer `run()` et `EMPTY`
locaux par ces fabriques (`const run = runFact; const EMPTY = emptyFacts();`), et tout
`rateLimitedAt: [x, y]` par `rateLimited: [{ at: x, rule: 'daily' }, { at: y, rule: 'daily' }]`.
`NOW` change : réécrire les dates relatives des tests par rapport au `NOW` du helper, sans
changer les écarts.

- [ ] **Step 2 : écrire les tests qui échouent**

`tests/unit/observability/fact-filters.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import {
  DEFAULT_FILTERS,
  activeDimensions,
  filterFacts,
  parseFilters,
} from '../../../src/features/observability/domain/services/fact-filters';
import { emptyFacts, runFact } from '../../helpers/observability-facts';

const AGENTS = ['onboardingOrchestrator', 'knowledgeAgent'];

describe('parseFilters', () => {
  it('rend les défauts sans paramètre', () => {
    expect(parseFilters({}, AGENTS)).toEqual({ ok: true, filters: DEFAULT_FILTERS });
  });

  it('accepte les valeurs connues', () => {
    expect(
      parseFilters({ window: '24h', agent: 'knowledgeAgent', link: 'gemini', surface: 'dm' }, AGENTS),
    ).toEqual({
      ok: true,
      filters: { window: '24h', agent: 'knowledgeAgent', link: 'gemini', surface: 'dm' },
    });
  });

  it.each([
    [{ window: '30d' }, 'window'],
    [{ agent: 'xxx' }, 'agent'],
    [{ link: 'openai' }, 'link'],
    [{ surface: 'mpim' }, 'surface'],
  ])('refuse %o sans repli silencieux', (query, invalid) => {
    expect(parseFilters(query, AGENTS)).toEqual({ ok: false, invalid });
  });
});

describe('filterFacts', () => {
  const facts = emptyFacts({
    runs: [
      runFact({ agentId: 'knowledgeAgent', servedLink: 'google', surface: 'dm' }),
      runFact({ agentId: 'onboardingOrchestrator', servedLink: 'groq', surface: 'channel' }),
      runFact({ agentId: 'knowledgeAgent', servedLink: 'groq', surface: null, stage2: false }),
    ],
    shortCircuits: [
      { at: 1, kind: 'bare_greeting', surface: 'dm', durationMs: 5 },
      { at: 2, kind: 'bare_greeting', surface: 'channel', durationMs: 5 },
    ],
  });

  it('agent, maillon et surface se cumulent', () => {
    const out = filterFacts(facts, { ...DEFAULT_FILTERS, agent: 'knowledgeAgent', link: 'gemini' });
    expect(out.runs).toHaveLength(1);
  });

  it('la surface filtre aussi les court-circuits, et écarte les lignes sans surface', () => {
    const out = filterFacts(facts, { ...DEFAULT_FILTERS, surface: 'dm' });
    expect(out.runs).toHaveLength(1);
    expect(out.shortCircuits).toHaveLength(1);
  });

  it('aucun filtre actif : les faits sortent tels quels', () => {
    expect(filterFacts(facts, DEFAULT_FILTERS)).toBe(facts);
    expect(activeDimensions(DEFAULT_FILTERS)).toEqual([]);
    expect(activeDimensions({ ...DEFAULT_FILTERS, link: 'groq', surface: 'dm' })).toEqual(['link', 'surface']);
  });
});
```

Dans `observability-facts-repository.test.ts` : ajouter `resource_id TEXT` à la table créée, un
paramètre `resourceId` à `seed` (cinquième élément du tuple, `null` par défaut), et :

```ts
  it('lit une ligne de l’étape 2, une ancienne, un court-circuit, un refus et la troncature', async () => {
    const repo = await seed([
      ['AGENT_RUN', 'success', JSON.stringify({
        durationMs: 4000, servedLink: 'groq', threadKey: 'abcdef0123', surface: 'dm',
        accessLevel: 'full', route: { tier: 'topic', requiredTool: 'findExpertise' },
        failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
        toolSpans: [{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }],
        cachedInputTokens: 100, ungrounded: { checked: 1, missing: 0 }, inputTokens: 3000,
        toolCalls: ['findExpertise'], unsupportedClaim: null,
      }), '-1 hours', 'knowledgeAgent'],
      ['AGENT_RUN', 'success', JSON.stringify({ durationMs: 3000 }), '-2 hours', 'onboardingOrchestrator'],
      ['SHORT_CIRCUIT', 'success', JSON.stringify({ isDm: true, durationMs: 12 }), '-3 hours', 'bare_greeting'],
      ['AUTHZ_DENIED', 'denied', JSON.stringify({ isDirectMessage: false }), '-4 hours', null],
      ['RATE_LIMITED', 'denied', JSON.stringify({ rule: 'burst' }), '-5 hours', null],
    ]);
    const facts = await repo.readFacts(new Date());
    const [recent, old] = facts.runs;
    expect(recent).toMatchObject({
      agentId: 'knowledgeAgent', stage2: true, surface: 'dm', manager: true, routeTier: 'topic',
      requiredTool: 'findExpertise', threadKey: 'abcdef0123', cachedInputTokens: 100,
      failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
      toolSpans: [{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }],
      ungrounded: { checked: 1, missing: 0 }, unsupportedClaim: false,
    });
    expect(old).toMatchObject({ stage2: false, surface: null, failedLinks: null, toolSpans: null, ungrounded: null });
    expect(facts.shortCircuits).toEqual([expect.objectContaining({ kind: 'bare_greeting', surface: 'dm', durationMs: 12 })]);
    expect(facts.authzDenied).toEqual([expect.objectContaining({ surface: 'channel' })]);
    expect(facts.rateLimited).toEqual([expect.objectContaining({ rule: 'burst' })]);
    expect(facts.read).toBe(5);
    expect(facts.truncated).toBe(false);
  });
```

- [ ] **Step 3 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/observability`
Expected : FAIL (types et module `fact-filters` absents).

- [ ] **Step 4 : port et mappers**

Remplacer les interfaces du port par celles du bloc *Interfaces* (conserver
`OBSERVABILITY_WINDOW_DAYS`, `ServedLinkFact`, `DedupOutcome`, `DedupFact`, `HealthFact`,
`DispatchFact`, `ObservabilityFactsRepository`).

Dans `observability-fact-mappers.ts`, remplacer `toRunFact` et ajouter :

```ts
const TIERS: readonly string[] = [
  'reminder', 'escape', 'channel_invite', 'structural', 'sticky', 'sticky_overridden', 'topic', 'default',
];
const KINDS: readonly string[] = ['quota', 'schema', 'timeout', 'other'];
const OUTCOMES_TOOL: readonly string[] = ['ok', 'threw', 'denied'];

function strings(value: unknown): readonly string[] | null {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : null;
}

function records(value: unknown): Record<string, unknown>[] | null {
  return Array.isArray(value)
    ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object')
    : null;
}

function surfaceOf(value: unknown): Surface | null {
  return value === 'dm' || value === 'channel' ? value : null;
}

function failedLinksOf(value: unknown): FailedLinkFact[] | null {
  return (
    records(value)?.map((l) => ({
      link: typeof l.link === 'string' ? l.link : 'unknown',
      status: typeof l.status === 'number' ? l.status : null,
      kind: (KINDS.includes(String(l.kind)) ? l.kind : 'other') as FailedLinkFact['kind'],
    })) ?? null
  );
}

function toolSpansOf(value: unknown): ToolSpanFact[] | null {
  return (
    records(value)
      ?.filter((s) => typeof s.tool === 'string' && OUTCOMES_TOOL.includes(String(s.outcome)))
      .map((s) => ({
        tool: s.tool as string,
        durationMs: ms(s.durationMs) ?? 0,
        outcome: s.outcome as ToolSpanFact['outcome'],
      })) ?? null
  );
}

function ungroundedOf(value: unknown): RunFact['ungrounded'] {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const u = value as Record<string, unknown>;
  return { checked: count(u.checked), missing: count(u.missing) };
}

export function toRunFact(
  row: { at: number; status: string; resourceId: string | null },
  details: Record<string, unknown> | null,
): RunFact {
  const d = details ?? {};
  const route = d.route && typeof d.route === 'object' ? (d.route as Record<string, unknown>) : null;
  const link =
    typeof d.servedLink === 'string' && LINKS.includes(d.servedLink)
      ? (d.servedLink as ServedLinkFact)
      : null;
  return {
    at: row.at,
    status: row.status,
    agentId: row.resourceId,
    durationMs: ms(d.durationMs),
    queueMs: ms(d.queueMs),
    firstSignalMs: ms(d.firstSignalMs),
    modelMs: ms(d.modelMs),
    postMs: ms(d.postMs),
    servedLink: link,
    steps: ms(d.steps),
    inputTokens: ms(d.inputTokens),
    outputTokens: ms(d.outputTokens),
    toolCalls: strings(d.toolCalls),
    actedOn: strings(d.actedOn),
    unsupportedClaim: typeof d.unsupportedClaim === 'string',
    deliveryPromise: typeof d.deliveryPromise === 'string',
    truncated: d.truncated === true,
    redacted: count(d.redacted),
    blocked: d.blocked === true || row.status === 'denied',
    stage2: typeof d.threadKey === 'string',
    surface: surfaceOf(d.surface),
    manager: typeof d.accessLevel === 'string' ? d.accessLevel === 'full' : null,
    routeTier: route && TIERS.includes(String(route.tier)) ? String(route.tier) : null,
    requiredTool: route && typeof route.requiredTool === 'string' ? route.requiredTool : null,
    threadKey: typeof d.threadKey === 'string' ? d.threadKey : null,
    cachedInputTokens: ms(d.cachedInputTokens),
    failedLinks: failedLinksOf(d.failedLinks),
    toolSpans: toolSpansOf(d.toolSpans),
    ungrounded: ungroundedOf(d.ungrounded),
  };
}

export function toShortCircuitFact(
  at: number,
  kind: string | null,
  details: Record<string, unknown> | null,
): ShortCircuitFact | null {
  if (!kind) {
    return null;
  }
  const isDm = details?.isDm;
  return {
    at,
    kind,
    surface: isDm === true ? 'dm' : isDm === false ? 'channel' : null,
    durationMs: ms(details?.durationMs),
  };
}
```

Le fichier dépasse alors 200 lignes : déplacer `toShortCircuitFact`, `toDedupFact`,
`toHealthFact` et `toDispatchFact` dans un nouveau
`observability-event-mappers.ts`, à côté, et mettre à jour les imports. Les helpers `ms` et
`count` sont alors exportés depuis `observability-fact-mappers.ts`.

- [ ] **Step 5 : dépôt**

Dans `drizzle-observability-facts.repository.ts` :
- `Row` gagne `resource_id: string | null` ; la requête lit `SELECT action, status, resource_id,
  details, created_at` et la liste `IN (…)` gagne `${AUDIT_ACTIONS.shortCircuit}` et
  `${AUDIT_ACTIONS.authzDenied}` ;
- `split` initialise `rateLimited: []`, `shortCircuits: []`, `authzDenied: []` (et plus
  `rateLimitedAt`) ;
- une ligne `AGENT_RUN` illisible devient `toRunFact({ at, status: row.status, resourceId:
  row.resource_id }, null)` ;
- `route` reçoit `row` en entier et ajoute :

```ts
    } else if (action === AUDIT_ACTIONS.rateLimited) {
      facts.rateLimited.push({
        at,
        rule: typeof details?.rule === 'string' ? details.rule : null,
      });
    } else if (action === AUDIT_ACTIONS.shortCircuit) {
      const fact = toShortCircuitFact(at, row.resource_id, details);
      if (fact) {
        facts.shortCircuits.push(fact);
      }
    } else if (action === AUDIT_ACTIONS.authzDenied) {
      const isDm = details?.isDirectMessage;
      facts.authzDenied.push({
        at,
        surface: isDm === true ? 'dm' : isDm === false ? 'channel' : null,
      });
    }
```

  (les `else if` existants pour `slackDedup`, `modelHealth` et le `else` final restent : placer
  ces trois branches **avant** le `else` final, qui traite `REMINDERS_DISPATCH`) ;
- `readFacts` rend en plus `read: rows.length` et `truncated: rows.length >= CAP`.

`route` est une méthode longue : si `function-length` la signale, sortir les trois nouvelles
branches dans une fonction `routeAccessEvent(facts, row, at, details): boolean` qui rend `true`
quand elle a pris la ligne.

- [ ] **Step 6 : filtres**

`src/features/observability/domain/services/fact-filters.ts` :

```ts
import type { ObservabilityFacts, RunFact, Surface } from '../ports/observability-facts.repository';

export type WindowFilter = '24h' | '7d' | '14d';
export type LinkFilter = 'all' | 'groq' | 'gemini' | 'mistral' | 'unknown';
export type SurfaceFilter = 'all' | 'dm' | 'channel';
export type FilterDimension = 'agent' | 'link' | 'surface';

export interface FactFilters {
  readonly window: WindowFilter;
  readonly agent: string;
  readonly link: LinkFilter;
  readonly surface: SurfaceFilter;
}

export const DEFAULT_FILTERS: FactFilters = {
  window: '7d',
  agent: 'all',
  link: 'all',
  surface: 'all',
};

export const WINDOW_DAYS: Readonly<Record<WindowFilter, number>> = { '24h': 1, '7d': 7, '14d': 14 };

const WINDOWS: readonly string[] = ['24h', '7d', '14d'];
const LINKS: readonly string[] = ['all', 'groq', 'gemini', 'mistral', 'unknown'];
const SURFACES: readonly string[] = ['all', 'dm', 'channel'];
const LINK_FACT: Readonly<Record<string, string>> = {
  groq: 'groq',
  gemini: 'google',
  mistral: 'mistral',
  unknown: 'unknown',
};

export function parseFilters(
  query: Readonly<Record<string, string | undefined>>,
  knownAgents: readonly string[],
): { ok: true; filters: FactFilters } | { ok: false; invalid: string } {
  const window = query.window ?? DEFAULT_FILTERS.window;
  const agent = query.agent ?? DEFAULT_FILTERS.agent;
  const link = query.link ?? DEFAULT_FILTERS.link;
  const surface = query.surface ?? DEFAULT_FILTERS.surface;
  if (!WINDOWS.includes(window)) {
    return { ok: false, invalid: 'window' };
  }
  if (agent !== 'all' && !knownAgents.includes(agent)) {
    return { ok: false, invalid: 'agent' };
  }
  if (!LINKS.includes(link)) {
    return { ok: false, invalid: 'link' };
  }
  if (!SURFACES.includes(surface)) {
    return { ok: false, invalid: 'surface' };
  }
  return {
    ok: true,
    filters: {
      window: window as WindowFilter,
      agent,
      link: link as LinkFilter,
      surface: surface as SurfaceFilter,
    },
  };
}

export function activeDimensions(filters: FactFilters): FilterDimension[] {
  return (['agent', 'link', 'surface'] as const).filter((d) => filters[d] !== 'all');
}

function keepsSurface(surface: Surface | null, filter: SurfaceFilter): boolean {
  return filter === 'all' || surface === filter;
}

function keepsRun(run: RunFact, filters: FactFilters): boolean {
  return (
    (filters.agent === 'all' || run.agentId === filters.agent) &&
    (filters.link === 'all' || run.servedLink === LINK_FACT[filters.link]) &&
    keepsSurface(run.surface, filters.surface)
  );
}

export function filterFacts(facts: ObservabilityFacts, filters: FactFilters): ObservabilityFacts {
  if (activeDimensions(filters).length === 0) {
    return facts;
  }
  return {
    ...facts,
    runs: facts.runs.filter((r) => keepsRun(r, filters)),
    shortCircuits: facts.shortCircuits.filter((s) => keepsSurface(s.surface, filters.surface)),
    authzDenied: facts.authzDenied.filter((a) => keepsSurface(a.surface, filters.surface)),
  };
}
```

La fenêtre ne filtre pas les faits : elle change la période sur laquelle chaque lecture
calcule (tâche 9). La dérive garde ses 14 jours.

- [ ] **Step 7 : adapter les lectures existantes**

Dans `observability-snapshot.ts`, l'appel devient
`serviceReadings(facts.runs, facts.rateLimited.map((r) => r.at), context.now, lookup)` : la
tâche 9 reprend cette fonction, ce pont sert seulement à garder la suite verte ici.

- [ ] **Step 8 : vérifier**

Run : `npm run typecheck && npx vitest run tests/unit/observability`
Expected : PASS.

- [ ] **Step 9 : commit**

```bash
git add src/features/observability tests/helpers/observability-facts.ts tests/unit/observability
git commit -m "feat(observabilité): lecture des traces de l'étape 2, des court-circuits et des refus ; filtres côté serveur

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8 : dérivations pures

**Files :**
- Create : `src/features/observability/domain/services/run-derivations.ts`
- Create : `src/features/observability/domain/services/drift.ts`
- Test : `tests/unit/observability/run-derivations.test.ts`, `tests/unit/observability/drift.test.ts`

**Interfaces :**
- Consumes : `RunFact`, `ShortCircuitFact` (tâche 7) ; `agentHasTool` (`src/shared/agent-capabilities.ts`).
- Produces (`run-derivations.ts`) :
  ```ts
  export const MAX_TOOL_CALLS = 4;
  export const MISROUTE_FOLLOWUP_MS = 600_000;
  export const REPHRASE_MS = 120_000;
  export interface TrajectoryVerdict { readonly requiredToolMissed: boolean; readonly tooManyCalls: boolean; readonly toolThrew: boolean }
  export function trajectory(run: RunFact): TrajectoryVerdict | null;  // null si !stage2
  export function failsTrajectory(v: TrajectoryVerdict): boolean;
  export function misroutes(runs: readonly RunFact[]): { likely: number; measured: number };
  export function rephrasings(runs: readonly RunFact[]): { count: number; measured: number };
  export function savedTokens(shortCircuits: number, runs: readonly RunFact[]): number | null;
  export const PRICES_USD_PER_MTOK: Readonly<Record<'groq' | 'google' | 'mistral', { input: number; output: number; asOf: string }>>;
  export function equivalentCostUsd(runs: readonly RunFact[]): number | null;
  export const GROQ_DAILY_TOKEN_QUOTA: { readonly tokens: number; readonly asOf: string };
  ```
- Produces (`drift.ts`) :
  ```ts
  export function jensenShannon(p: Readonly<Record<string, number>>, q: Readonly<Record<string, number>>): number | null;
  export function ksStatistic(a: readonly number[], b: readonly number[]): number | null;
  ```

- [ ] **Step 1 : relever les constantes datées**

Avant d'écrire `PRICES_USD_PER_MTOK` et `GROQ_DAILY_TOKEN_QUOTA`, relever les valeurs sur les
pages officielles du jour (`groq.com/pricing` et la page des limites de la console Groq,
`ai.google.dev/gemini-api/docs/pricing`, `mistral.ai/pricing`) et noter les URL dans le message
de commit. Valeurs de départ, **à remplacer** si la page dit autre chose :

| Maillon | Entrée $/M tok | Sortie $/M tok |
|---|---|---|
| groq `openai/gpt-oss-120b` | 0.15 | 0.60 |
| google `gemini-3.5-flash` (redirigé vers 3.6-flash) | 0.30 | 2.50 |
| mistral `ministral-8b-2512` | 0.10 | 0.10 |

Quota journalier Groq de `gpt-oss-120b` en palier gratuit : **200 000 tokens/jour** (cohérent
avec `x-ratelimit-limit-tokens: 8000` par minute relevé le 2026-08-15). `asOf: '2026-11-09'`.
Ce sont des **équivalents**, pas une facture (spec §4, §12).

- [ ] **Step 2 : écrire les tests qui échouent**

`tests/unit/observability/run-derivations.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import {
  equivalentCostUsd,
  failsTrajectory,
  misroutes,
  rephrasings,
  savedTokens,
  trajectory,
} from '../../../src/features/observability/domain/services/run-derivations';
import { NOW, runFact } from '../../helpers/observability-facts';

const MIN = 60_000;

describe('trajectoire', () => {
  it('outil exigé non appelé', () => {
    const v = trajectory(runFact({ requiredTool: 'generateDocument', toolCalls: [] }))!;
    expect(v.requiredToolMissed).toBe(true);
    expect(failsTrajectory(v)).toBe(true);
  });

  it('plus de 4 appels, ou un outil levé', () => {
    expect(trajectory(runFact({ toolCalls: ['a', 'b', 'c', 'd', 'e'] }))!.tooManyCalls).toBe(true);
    expect(
      trajectory(runFact({ toolSpans: [{ tool: 'a', durationMs: 1, outcome: 'threw' }] }))!.toolThrew,
    ).toBe(true);
  });

  it('un tour propre passe ; une ligne ancienne n’est pas mesurée', () => {
    const v = trajectory(runFact({ requiredTool: 'findExpertise', toolCalls: ['findExpertise'] }))!;
    expect(failsTrajectory(v)).toBe(false);
    expect(trajectory(runFact({ stage2: false }))).toBeNull();
  });
});

describe('mauvais aiguillage probable', () => {
  it('outil exigé non câblé sur l’agent servi', () => {
    const r = misroutes([runFact({ agentId: 'notificationAgent', requiredTool: 'generateDocument' })]);
    expect(r).toEqual({ likely: 1, measured: 1 });
  });

  it('changement d’agent sur le même fil en moins de 10 min', () => {
    const r = misroutes([
      runFact({ at: NOW - 20 * MIN, threadKey: 'f1', agentId: 'notificationAgent' }),
      runFact({ at: NOW - 15 * MIN, threadKey: 'f1', agentId: 'onboardingOrchestrator' }),
      runFact({ at: NOW - 2 * MIN, threadKey: 'f1', agentId: 'onboardingOrchestrator' }),
    ]);
    expect(r).toEqual({ likely: 1, measured: 3 });
  });

  it('au-delà de 10 min, ou sur un autre fil, ce n’est pas un aiguillage', () => {
    const r = misroutes([
      runFact({ at: NOW - 30 * MIN, threadKey: 'f1', agentId: 'notificationAgent' }),
      runFact({ at: NOW - 5 * MIN, threadKey: 'f1', agentId: 'onboardingOrchestrator' }),
      runFact({ at: NOW - 4 * MIN, threadKey: 'f2', agentId: 'knowledgeAgent' }),
    ]);
    expect(r.likely).toBe(0);
  });

  it('les lignes anciennes ne sont pas mesurées', () => {
    expect(misroutes([runFact({ stage2: false })])).toEqual({ likely: 0, measured: 0 });
  });
});

describe('reformulation', () => {
  it('deux tours du même fil à moins de 120 s, le second sans outil agissant', () => {
    const r = rephrasings([
      runFact({ at: NOW - 100_000, threadKey: 'f1' }),
      runFact({ at: NOW - 30_000, threadKey: 'f1', actedOn: [] }),
    ]);
    expect(r).toEqual({ count: 1, measured: 2 });
  });

  it('un second tour qui agit n’est pas une reformulation', () => {
    const r = rephrasings([
      runFact({ at: NOW - 100_000, threadKey: 'f1' }),
      runFact({ at: NOW - 30_000, threadKey: 'f1', actedOn: ['generateDocument'] }),
    ]);
    expect(r.count).toBe(0);
  });
});

describe('économies et coût équivalents', () => {
  it('court-circuits × médiane des tokens d’entrée de l’orchestrateur', () => {
    const runs = [1000, 2000, 3000].map((inputTokens) => runFact({ inputTokens }));
    expect(savedTokens(4, runs)).toBe(8000);
    expect(savedTokens(4, [])).toBeNull();
  });

  it('coût : somme par maillon, null sans tokens', () => {
    expect(equivalentCostUsd([runFact({ inputTokens: 1_000_000, outputTokens: 0, servedLink: 'groq' })])).toBeCloseTo(0.15);
    expect(equivalentCostUsd([runFact({ inputTokens: null, outputTokens: null })])).toBeNull();
  });
});
```

(Si l'étape 1 a changé un tarif, ajuster `0.15` dans ce test.)

`tests/unit/observability/drift.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import { jensenShannon, ksStatistic } from '../../../src/features/observability/domain/services/drift';

describe('jensenShannon (base 2, entre 0 et 1)', () => {
  it('0 pour deux répartitions identiques, 1 pour deux disjointes', () => {
    expect(jensenShannon({ a: 5, b: 5 }, { a: 1, b: 1 })).toBeCloseTo(0);
    expect(jensenShannon({ a: 3 }, { b: 3 })).toBeCloseTo(1);
  });

  it('null si un côté est vide', () => {
    expect(jensenShannon({}, { a: 1 })).toBeNull();
  });
});

describe('ksStatistic', () => {
  it('0 pour deux échantillons égaux, 1 pour deux séparés', () => {
    expect(ksStatistic([1, 2, 3], [1, 2, 3])).toBe(0);
    expect(ksStatistic([1, 2, 3], [10, 11, 12])).toBe(1);
  });

  it('null si un côté est vide', () => {
    expect(ksStatistic([], [1])).toBeNull();
  });
});
```

- [ ] **Step 3 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/observability/run-derivations.test.ts tests/unit/observability/drift.test.ts`
Expected : FAIL, modules introuvables.

- [ ] **Step 4 : implémenter `run-derivations.ts`**

```ts
import { agentHasTool } from '../../../../shared/agent-capabilities';
import type { RunFact } from '../ports/observability-facts.repository';
import { percentile } from './signal-stats';

export const MAX_TOOL_CALLS = 4;
export const MISROUTE_FOLLOWUP_MS = 600_000;
export const REPHRASE_MS = 120_000;

export const PRICES_USD_PER_MTOK = {
  groq: { input: 0.15, output: 0.6, asOf: '2026-11-09' },
  google: { input: 0.3, output: 2.5, asOf: '2026-11-09' },
  mistral: { input: 0.1, output: 0.1, asOf: '2026-11-09' },
} as const;

export const GROQ_DAILY_TOKEN_QUOTA = { tokens: 200_000, asOf: '2026-11-09' } as const;

export interface TrajectoryVerdict {
  readonly requiredToolMissed: boolean;
  readonly tooManyCalls: boolean;
  readonly toolThrew: boolean;
}

export function trajectory(run: RunFact): TrajectoryVerdict | null {
  if (!run.stage2) {
    return null;
  }
  const calls = run.toolCalls ?? [];
  return {
    requiredToolMissed: run.requiredTool !== null && !calls.includes(run.requiredTool),
    tooManyCalls: calls.length > MAX_TOOL_CALLS,
    toolThrew: (run.toolSpans ?? []).some((s) => s.outcome === 'threw'),
  };
}

export function failsTrajectory(v: TrajectoryVerdict): boolean {
  return v.requiredToolMissed || v.tooManyCalls || v.toolThrew;
}

function byThread(runs: readonly RunFact[]): RunFact[][] {
  const threads = new Map<string, RunFact[]>();
  for (const run of runs) {
    if (run.stage2 && run.threadKey) {
      threads.set(run.threadKey, [...(threads.get(run.threadKey) ?? []), run]);
    }
  }
  return [...threads.values()].map((t) => [...t].sort((a, b) => a.at - b.at));
}

export function misroutes(runs: readonly RunFact[]): { likely: number; measured: number } {
  const measured = runs.filter((r) => r.stage2);
  const flagged = new Set<RunFact>();
  for (const run of measured) {
    if (run.requiredTool && run.agentId && !agentHasTool(run.agentId, run.requiredTool)) {
      flagged.add(run);
    }
  }
  for (const thread of byThread(runs)) {
    thread.forEach((run, i) => {
      const next = thread[i + 1];
      if (next && next.at - run.at < MISROUTE_FOLLOWUP_MS && next.agentId !== run.agentId) {
        flagged.add(run);
      }
    });
  }
  return { likely: flagged.size, measured: measured.length };
}

export function rephrasings(runs: readonly RunFact[]): { count: number; measured: number } {
  let count = 0;
  for (const thread of byThread(runs)) {
    thread.forEach((run, i) => {
      const previous = thread[i - 1];
      if (previous && run.at - previous.at < REPHRASE_MS && (run.actedOn ?? []).length === 0) {
        count += 1;
      }
    });
  }
  return { count, measured: runs.filter((r) => r.stage2).length };
}

export function savedTokens(shortCircuits: number, runs: readonly RunFact[]): number | null {
  const median = percentile(
    runs
      .filter((r) => r.agentId === 'onboardingOrchestrator')
      .map((r) => r.inputTokens)
      .filter((v): v is number => v !== null),
    50,
  );
  return median === null ? null : shortCircuits * median;
}

export function equivalentCostUsd(runs: readonly RunFact[]): number | null {
  let total = 0;
  let priced = 0;
  for (const run of runs) {
    const link = run.servedLink;
    if (link !== 'groq' && link !== 'google' && link !== 'mistral') {
      continue;
    }
    if (run.inputTokens === null && run.outputTokens === null) {
      continue;
    }
    const price = PRICES_USD_PER_MTOK[link];
    total += ((run.inputTokens ?? 0) * price.input + (run.outputTokens ?? 0) * price.output) / 1e6;
    priced += 1;
  }
  return priced === 0 ? null : Math.round(total * 10_000) / 10_000;
}
```

Le second critère du mauvais aiguillage marque le tour **quitté** : c'est lui que l'agent
suivant a dû reprendre. `savedTokens` reçoit l'**orchestrateur** parce qu'un court-circuit
évite le tour qui serait parti au défaut. Ce chiffre est un équivalent.

- [ ] **Step 5 : implémenter `drift.ts`**

```ts
function normalize(counts: Readonly<Record<string, number>>): Map<string, number> | null {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) {
    return null;
  }
  return new Map(Object.entries(counts).map(([k, v]) => [k, v / total]));
}

function kl(p: Map<string, number>, m: Map<string, number>): number {
  let sum = 0;
  for (const [key, pk] of p) {
    if (pk > 0) {
      sum += pk * Math.log2(pk / (m.get(key) ?? 1));
    }
  }
  return sum;
}

export function jensenShannon(
  p: Readonly<Record<string, number>>,
  q: Readonly<Record<string, number>>,
): number | null {
  const pn = normalize(p);
  const qn = normalize(q);
  if (!pn || !qn) {
    return null;
  }
  const keys = new Set([...pn.keys(), ...qn.keys()]);
  const m = new Map([...keys].map((k) => [k, ((pn.get(k) ?? 0) + (qn.get(k) ?? 0)) / 2]));
  return Math.round(((kl(pn, m) + kl(qn, m)) / 2) * 1000) / 1000;
}

export function ksStatistic(a: readonly number[], b: readonly number[]): number | null {
  if (a.length === 0 || b.length === 0) {
    return null;
  }
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  const cdf = (sorted: number[], x: number) => sorted.filter((v) => v <= x).length / sorted.length;
  let d = 0;
  for (const x of [...sa, ...sb]) {
    d = Math.max(d, Math.abs(cdf(sa, x) - cdf(sb, x)));
  }
  return Math.round(d * 1000) / 1000;
}
```

À vingt messages par jour, `cdf` en O(n²) reste sous la milliseconde : la lisibilité prime.

- [ ] **Step 6 : vérifier**

Run : `npx vitest run tests/unit/observability tests/unit/quality/architecture.test.ts`
Expected : PASS.

- [ ] **Step 7 : commit**

```bash
git add src/features/observability/domain/services/run-derivations.ts src/features/observability/domain/services/drift.ts tests/unit/observability/run-derivations.test.ts tests/unit/observability/drift.test.ts
git commit -m "feat(observabilité): dérivations à la lecture — trajectoire, aiguillage, reformulation, économies, coût, dérive

Tarifs et quota relevés le 2026-11-09 : <URL des pages consultées>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9 : catalogue en onglets — fiches et lectures (Vue d'ensemble, Latence, Tokens, Qualité)

**Files :**
- Modify : `src/features/observability/domain/value-objects/signal.ts`
- Create : `src/features/observability/domain/services/reading-kit.ts`
- Modify : `signal-catalogue-service.ts`, `signal-catalogue-ops.ts` (ajout de `tab` et `filterableBy`)
- Create : `signal-catalogue-overview.ts`, `signal-catalogue-tokens.ts`, `signal-catalogue-quality.ts`
- Modify : `signal-readings-service.ts` (fenêtre paramétrée), `signal-readings-ops.ts`
- Create : `readings-overview.ts`, `readings-latency.ts`, `readings-tokens.ts`, `readings-quality.ts`
- Modify : `signal-catalogue.ts`
- Test : `tests/unit/observability/signal-catalogue.test.ts` (compléter),
  `tests/unit/observability/readings-stage2-a.test.ts`

**Interfaces :**
- Produces (`signal.ts`) :
  ```ts
  export type SignalTab = 'overview' | 'latency' | 'tokens' | 'quality' | 'tools'
    | 'routing' | 'reliability' | 'security' | 'no_model' | 'platform';
  export const SIGNAL_TABS: readonly SignalTab[];   // dans cet ordre
  export type SignalUnit = … | 'usd';               // 'usd' ajouté
  // SignalDefinition gagne :
  readonly tab: SignalTab;
  readonly filterableBy: readonly FilterDimension[];
  // SignalReading gagne :
  readonly breakdown?: Readonly<Record<string, number | string | null>>;
  readonly unfiltered?: readonly FilterDimension[];
  ```
  `FilterDimension` est importé (en type) de `../services/fact-filters`. Si
  `architecture.test.ts` refuse qu'un value-object importe un service, déplacer
  `FilterDimension` dans `signal.ts` et le réexporter **non** : `fact-filters.ts` l'importe de
  `signal.ts`.
- Produces (`reading-kit.ts`) :
  ```ts
  export const DAY = 86_400_000;
  export interface ReadingContext { readonly now: number; readonly days: number; readonly deploymentCommit: string | null }
  export type Def = (id: string) => SignalDefinition;
  export type Readings = (facts: ObservabilityFacts, ctx: ReadingContext, def: Def) => SignalReading[];
  export function within(at: number, now: number, days: number): boolean;
  export function inWindow<T extends { at: number }>(items: readonly T[], ctx: ReadingContext): T[];
  export function share(part: number, total: number): number | null;
  export function nums<T>(items: readonly T[], pick: (t: T) => number | null): number[];
  export function judged(def: Def, id: string, value: number | null, n: number, extra?: Partial<SignalReading>): SignalReading;
  export function stage2Reading(def: Def, id: string, value: number | null, measured: number, all: number, extra?: Partial<SignalReading>): SignalReading;
  export function countBy<T>(items: readonly T[], key: (t: T) => string | null): Record<string, number>;
  export function dailySeries<T extends { at: number }>(items: readonly T[], now: number, compute: (day: readonly T[]) => number | null): SeriesPoint[];
  ```
  `stage2Reading` rend `not_measured` quand `measured === 0` et `all > 0` (lignes anciennes
  seulement), sinon `judged(...)`.

Les fiches se suivent dans les tableaux ci-dessous. **Chaque ligne devient un objet
`SignalDefinition` complet** dans le fichier de catalogue de son onglet, avec
`persistence: 1`, `layer` (`service` pour les lectures d'exécution, `health` pour la
fiabilité, `freshness` pour la plateforme, `idempotence` pour la sécurité et l'absence de
modèle), `frequency: 'per_message'` sauf mention, et `source.from` égal à la table lue
(`["audit_logs (action='AGENT_RUN')"]`, ou `SHORT_CIRCUIT`, `AUTHZ_DENIED`, `RATE_LIMITED`).
`R` = `['agent', 'link', 'surface']`.

**Rangement des 16 signaux existants** (ajouter `tab` et `filterableBy`) :

| id | tab | filterableBy |
|---|---|---|
| `latency_e2e`, `latency_breakdown`, `first_signal` | latency | R |
| `run_failure_rate` | reliability | R |
| `throughput` | overview | R |
| `served_by_mix`, `served_by_unknown` | reliability | `['agent', 'surface']` |
| `saturation` | reliability | `[]` |
| `model_health` | reliability | `[]` |
| `last_slack_event`, `last_cron`, `deployment_commit`, `slack_retries_vs_duplicates`, `reclaimed_claims`, `reminders` | platform | `[]` |
| `residual_risk` | security | `[]` |

**Vue d'ensemble** (`signal-catalogue-overview.ts`), unité `percent`, fenêtre `7d`,
propriétaire `manager`, `filterableBy: R`, seuils `direction: 'below'` :

| id | label | question | minSample | warn / critical | justification | action |
|---|---|---|---|---|---|---|
| `slo_answers` | Répond | Quelle part des messages reçoit une réponse sans échec technique ? | 20 | 95 / 85 | Objectif : 19 réponses sur 20. En dessous de 85 %, une personne sur sept voit une panne chaque semaine. | Ouvrir l’onglet Fiabilité : maillon tombé ou quota. |
| `slo_fast` | Vite | Quelle part des réponses arrive en moins de 15 s ? | 20 | 90 / 75 | 15 s est le seuil d’attention de `latency_e2e` ; 9 sur 10 dessous est tenable avec le repli Mistral. | Ouvrir l’onglet Latence : maillon et étapes des runs lents. |
| `slo_honest` | Ne ment pas | Quelle part des réponses n’a ni démenti ni entité non ancrée ? | 20 | 95 / 85 | Un démenti est un mensonge attrapé ; au-delà d’un sur vingt, la confiance s’use. | Ouvrir l’onglet Qualité : quelle famille domine. |
| `slo_right_agent` | Bon agent | Quelle part des messages est servie par le bon agent du premier coup ? | 20 | 90 / 80 | Les deux réponses les plus fausses de la campagne du 2026-08-11 venaient d’un mauvais aiguillage. | Ouvrir l’onglet Routage : palier et matrice. |

Chaque lecture porte `detail: { target, budgetLeft }` où `budgetLeft` est le nombre d'échecs
encore permis sur la fenêtre (négatif = budget dépassé).

**Latence** (`signal-catalogue-service.ts`, à la suite), propriétaire `developer`, fenêtre `7d` :

| id | label | question | unit | minSample | seuils | justification | action | filterableBy |
|---|---|---|---|---|---|---|---|---|
| `latency_by_agent` | Latence par agent (p95) | Un agent est-il plus lent que les autres ? | ms | 10 | warn 15 000 / crit 25 000, above | Mêmes bornes que `latency_e2e`, appliquées à l’agent le plus lent. | Comparer les étapes et les outils de cet agent. | `['link', 'surface']` |
| `latency_by_link` | Latence par maillon (p95) | Quel modèle fait attendre ? | ms | 10 | warn 15 000 / crit 25 000, above | Gemini mesuré à 7,5 s contre 1,1 s pour Groq le 2026-10-29. | Revoir l’ordre de la chaîne. | `['agent', 'surface']` |
| `tool_time_share` ★ | Part du temps dans les outils | Le temps est-il passé dans le modèle ou dans les outils ? | percent | 10 | aucun | — | Diagnostic : si > 50 %, attaquer l’outil le plus lent (onglet Outils). | R |

**Tokens et quota** (`signal-catalogue-tokens.ts`), propriétaire `developer`, fenêtre `7d`
sauf mention :

| id | label | question | unit | minSample | seuils | justification | action | filterableBy |
|---|---|---|---|---|---|---|---|---|
| `tokens_per_turn` | Tokens d’entrée par tour (p95) | Combien coûte un message en entrée ? | count | 20 | warn 6 000 / crit 10 000, above | 5 168 tokens par message mesurés le 2026-08-11 ; au-delà de 6 000 le quota journalier tombe sous 20 messages. | Réduire les étapes avant le prompt (CLAUDE.md, « l’entrée est cumulative »). | R |
| `tokens_per_day_vs_quota` | Quota Groq du jour | Quelle part du quota journalier Groq est consommée sur 24 h ? | percent | 1 | warn 70 / crit 90, above | Au-delà de 90 %, les messages suivants tombent sur Gemini puis Mistral (4 req/min). Quota : constante datée `GROQ_DAILY_TOKEN_QUOTA`. | Espacer, ou passer Groq en palier payant. | `['agent', 'surface']` ; `window: '24h'`, fenêtre **fixe** |
| `steps_per_turn` | Étapes par tour (p95) | Combien d’allers-retours avec le modèle par message ? | count | 20 | warn 4 / crit 6, above | `AGENT_MAX_STEPS = 6` ; chaque étape est une requête pleine. | Chercher l’outil qui fait boucler. | R |
| `equivalent_cost` | Coût équivalent | Combien coûterait ce trafic au tarif payant public ? | usd | 1 | aucun | — | Contexte : comparer au coût d’un palier payant. Tarifs datés `PRICES_USD_PER_MTOK`. | R |
| `cache_share` ★ | Part servie depuis le cache | Quelle part des tokens d’entrée vient du cache du fournisseur ? | percent | 10 | aucun | — | Diagnostic : le marqueur de session en tête du prompt casse le préfixe (rapport du 2026-11-09). | R |
| `saved_tokens` ★ | Tokens économisés | Combien de tokens les court-circuits ont-ils évités ? | count | 1 | aucun | — | Contexte : équivalent, pas une mesure. | `['surface']` |

**Qualité** (`signal-catalogue-quality.ts`), propriétaire `developer`, fenêtre `7d`,
`filterableBy: R`, seuils `above` :

| id | label | question | unit | minSample | warn / crit | justification | action |
|---|---|---|---|---|---|---|---|
| `unsupported_claims` | Fausses annonces démenties | Combien de réponses annoncent un acte qu’aucun outil n’a fait ? | percent | 20 | 2 / 5 | La réconciliation FAIT/NARRATION existe pour ce cas ; plus d’une sur cinquante signale une consigne qui dérive. | Relire les runs : agent et outil attendu. |
| `delivery_promises` | Promesses de livraison démenties | Combien de réponses promettent un envoi futur que rien ne tient ? | percent | 20 | 2 / 5 | Même famille que les fausses annonces. | Idem. |
| `truncated_answers` | Réponses coupées | Combien de réponses sont coupées par le plafond de sortie ? | percent | 20 | 2 / 5 | Une réponse coupée ment par omission. | Vérifier le maillon : Mistral coupe plus tôt. |
| `redacted_markers` | Marqueurs rédigés | Combien de réponses portaient un marqueur interne ? | count | 0 | 0 / 3 | Chaque cas est une fuite évitée de justesse (cf. 2026-08-15). | Relire le prompt de l’agent concerné. |
| `trajectory_checks` ★ | Contrôles de trajectoire | Quelle part des tours rate l’outil exigé, boucle ou voit un outil lever ? | percent | 20 | 10 / 25 | Signal de tri, provisoire : à recalibrer après deux semaines de traces. | Lire `detail` : quelle règle domine. |
| `ungrounded_entities` ★ | Entités non ancrées | Quelle part des réponses cite un email, une date, un nombre ou un canal absent des résultats d’outil ? | percent | 10 | 10 / 25 | Un contrôle sans modèle ; il compte aussi des faits venus de l’historique, d’où un seuil large. | Relire les tours signalés. |
| `rephrasings` ★ | Reformulations | Combien de messages suivent de près un autre sans qu’un outil agisse ? | percent | 20 | 15 / 30 | Signal de tri, affiché comme tel : une reformulation dit souvent « tu ne m’as pas compris ». | Lire le fil (le manager seul y a accès). |

- [ ] **Step 1 : écrire les tests qui échouent**

Compléter `tests/unit/observability/signal-catalogue.test.ts` :

```ts
import { SIGNAL_TABS } from '../../../src/features/observability/domain/value-objects/signal';

  it('chaque fiche est rangée dans un onglet connu et dit par quoi on la filtre', () => {
    for (const s of SIGNAL_CATALOGUE) {
      expect(SIGNAL_TABS, s.id).toContain(s.tab);
      expect(Array.isArray(s.filterableBy), s.id).toBe(true);
      for (const d of s.filterableBy) {
        expect(['agent', 'link', 'surface'], s.id).toContain(d);
      }
    }
  });

  it('les identifiants sont uniques', () => {
    const ids = SIGNAL_CATALOGUE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
```

(Le test existant qui exige une justification pour chaque seuil couvre les nouvelles fiches.)

`tests/unit/observability/readings-stage2-a.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, NOW, runFact } from '../../helpers/observability-facts';
import type { ObservabilityFacts } from '../../../src/features/observability/domain/ports/observability-facts.repository';

function reading(facts: ObservabilityFacts, id: string) {
  return buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: null }).signals.find(
    (s) => s.definition.id === id,
  )!.reading;
}

const many = (n: number, over: Parameters<typeof runFact>[0] = {}) =>
  Array.from({ length: n }, (_, i) => runFact({ at: NOW - (i + 1) * 60_000, ...over }));

describe('vue d’ensemble', () => {
  it('slo_answers : part sans échec technique, budget restant', () => {
    const r = reading(emptyFacts({ runs: [...many(19), runFact({ status: 'failure' })] }), 'slo_answers');
    expect(r.value).toBe(95);
    expect(r.state).toBe('ok');
    expect(r.detail).toMatchObject({ target: 95, budgetLeft: 0 });
  });

  it('un démenti n’est pas une panne technique', () => {
    const r = reading(
      emptyFacts({ runs: [...many(19), runFact({ status: 'failure', unsupportedClaim: true })] }),
      'slo_answers',
    );
    expect(r.value).toBe(100);
  });

  it('slo_honest : lignes anciennes seules → non mesuré, jamais 0', () => {
    expect(reading(emptyFacts({ runs: many(25, { stage2: false }) }), 'slo_honest').state).toBe('not_measured');
  });
});

describe('latence, tokens, qualité', () => {
  it('latency_by_link : p95 par maillon dans breakdown', () => {
    const r = reading(
      emptyFacts({ runs: [...many(10, { servedLink: 'groq', durationMs: 2000 }), ...many(10, { servedLink: 'google', durationMs: 8000 })] }),
      'latency_by_link',
    );
    expect(r.breakdown).toMatchObject({ groq: 2000, google: 8000 });
    expect(r.value).toBe(8000);
  });

  it('tokens_per_day_vs_quota : pourcentage du quota Groq sur 24 h', () => {
    const r = reading(emptyFacts({ runs: [runFact({ inputTokens: 90_000, outputTokens: 10_000 })] }), 'tokens_per_day_vs_quota');
    expect(r.value).toBe(50);
  });

  it('cache_share : tokens en cache sur tokens d’entrée', () => {
    const r = reading(emptyFacts({ runs: many(10, { inputTokens: 1000, cachedInputTokens: 250 }) }), 'cache_share');
    expect(r.value).toBe(25);
  });

  it('trajectory_checks : détail par règle', () => {
    const r = reading(
      emptyFacts({ runs: [...many(18), ...many(2, { requiredTool: 'generateDocument', toolCalls: [] })] }),
      'trajectory_checks',
    );
    expect(r.value).toBe(10);
    expect(r.detail).toMatchObject({ requiredToolMissed: 2, tooManyCalls: 0, toolThrew: 0 });
  });

  it('ungrounded_entities : ne compte que les tours contrôlés', () => {
    const r = reading(
      emptyFacts({ runs: [...many(9, { ungrounded: { checked: 2, missing: 0 } }), runFact({ ungrounded: { checked: 1, missing: 1 } }), ...many(5)] }),
      'ungrounded_entities',
    );
    expect(r.value).toBe(10);
    expect(r.n).toBe(10);
  });

  it('la fenêtre 24h restreint les lectures', () => {
    const facts = emptyFacts({ runs: [runFact({ at: NOW - 3 * 86_400_000, unsupportedClaim: true }), ...many(20)] });
    const week = buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: null });
    const day = buildObservabilitySnapshot(facts, {
      now: NOW,
      deploymentCommit: null,
      filters: { window: '24h', agent: 'all', link: 'all', surface: 'all' },
    });
    const pick = (s: typeof week) => s.signals.find((x) => x.definition.id === 'unsupported_claims')!.reading.value;
    expect(pick(week)).not.toBe(0);
    expect(pick(day)).toBe(0);
  });
});
```

Le dernier test dépend de l'argument `filters` du snapshot, ajouté à la tâche 10. Il est écrit
ici et marqué `it.todo` jusqu'à la tâche 10, qui le passe en `it` (c'est la seule exception :
la tâche 10 doit le réactiver, son étape 1 le rappelle).

- [ ] **Step 2 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/observability`
Expected : FAIL (`SIGNAL_TABS` absent, signaux inconnus).

- [ ] **Step 3 : value-objects et `reading-kit.ts`**

Dans `signal.ts`, ajouter les types de l'encadré *Interfaces* et :

```ts
export const SIGNAL_TABS: readonly SignalTab[] = [
  'overview', 'latency', 'tokens', 'quality', 'tools',
  'routing', 'reliability', 'security', 'no_model', 'platform',
];
```

`reading-kit.ts` :

```ts
import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SeriesPoint, SignalDefinition, SignalReading } from '../value-objects/signal';
import { judge } from './signal-stats';

export const DAY = 86_400_000;

export interface ReadingContext {
  readonly now: number;
  readonly days: number;
  readonly deploymentCommit: string | null;
}

export type Def = (id: string) => SignalDefinition;

export type Readings = (
  facts: ObservabilityFacts,
  ctx: ReadingContext,
  def: Def,
) => SignalReading[];

export function within(at: number, now: number, days: number): boolean {
  return at >= now - days * DAY && at <= now;
}

export function inWindow<T extends { at: number }>(items: readonly T[], ctx: ReadingContext): T[] {
  return items.filter((item) => within(item.at, ctx.now, ctx.days));
}

export function share(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part / total) * 1000) / 10;
}

export function nums<T>(items: readonly T[], pick: (t: T) => number | null): number[] {
  return items.map(pick).filter((v): v is number => v !== null);
}

export function judged(
  def: Def,
  id: string,
  value: number | null,
  n: number,
  extra: Partial<SignalReading> = {},
): SignalReading {
  return { id, state: judge(value, n, def(id)), value, n, ...extra };
}

export function stage2Reading(
  def: Def,
  id: string,
  value: number | null,
  measured: number,
  all: number,
  extra: Partial<SignalReading> = {},
): SignalReading {
  if (measured === 0 && all > 0) {
    return { id, state: 'not_measured', value: null, n: 0, ...extra };
  }
  return judged(def, id, value, measured, extra);
}

export function countBy<T>(items: readonly T[], key: (t: T) => string | null): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    if (k !== null) {
      counts[k] = (counts[k] ?? 0) + 1;
    }
  }
  return counts;
}

export function dailySeries<T extends { at: number }>(
  items: readonly T[],
  now: number,
  compute: (day: readonly T[]) => number | null,
): SeriesPoint[] {
  return Array.from({ length: 14 }, (_, i) => {
    const end = now - (13 - i) * DAY;
    const dayItems = items.filter((r) => r.at > end - DAY && r.at <= end);
    return {
      day: new Date(end).toISOString().slice(0, 10),
      value: compute(dayItems),
      n: dayItems.length,
    };
  });
}
```

Dans `signal-readings-service.ts`, supprimer `DAY`, `within`, `share`, `numbers`,
`dailySeries` locaux au profit de `reading-kit.ts` (`numbers` → `nums`), et changer la
signature en `Readings` :

```ts
export const serviceReadings: Readings = (facts, ctx, def) => {
  const runsAll = facts.runs;
  const runs = inWindow(runsAll, ctx);
  …
  const limited = inWindow(facts.rateLimited, ctx).length;
  …   saturation : Math.round((limited / ctx.days) * 10) / 10
};
```

`throughput` garde sa fenêtre fixe de 24 h. `latencyReadings(runs, runsAll, ctx.now, def)`
inchangé sinon. `signal-readings-ops.ts` : `opsReadings` devient aussi un `Readings`
(`(facts, ctx, def)`, `ctx.deploymentCommit` remplace `context.deploymentCommit`) ; il importe
`within` de `reading-kit.ts`.

- [ ] **Step 4 : fiches**

Écrire les objets `SignalDefinition` des tableaux ci-dessus dans
`signal-catalogue-overview.ts` (`OVERVIEW_SIGNALS`), à la suite de `SERVICE_SIGNALS` pour la
latence, dans `signal-catalogue-tokens.ts` (`TOKEN_SIGNALS`) et `signal-catalogue-quality.ts`
(`QUALITY_SIGNALS`). Exemple complet, à suivre pour chaque ligne :

```ts
  {
    id: 'slo_answers',
    layer: 'service',
    tab: 'overview',
    filterableBy: ['agent', 'link', 'surface'],
    label: 'Répond',
    question: 'Quelle part des messages reçoit une réponse sans échec technique ?',
    owner: 'manager',
    frequency: 'per_message',
    window: '7d',
    unit: 'percent',
    minSample: 20,
    thresholds: {
      warn: 95,
      critical: 85,
      direction: 'below',
      justification:
        'Objectif : 19 réponses sur 20. En dessous de 85 %, une personne sur sept voit une panne chaque semaine.',
    },
    persistence: 1,
    action: 'Ouvrir l’onglet Fiabilité : maillon tombé ou quota.',
    source: { from: ["audit_logs (action='AGENT_RUN')"] },
  },
```

Une fiche « aucun » seuil s'écrit `thresholds: null`. Ajouter `tab` et `filterableBy` aux 16
fiches existantes selon le tableau de rangement. `signal-catalogue.ts` concatène, dans l'ordre
des onglets : `OVERVIEW_SIGNALS, SERVICE_SIGNALS, TOKEN_SIGNALS, QUALITY_SIGNALS, OPS_SIGNALS`
(la tâche 10 ajoute les autres).

- [ ] **Step 5 : lectures**

`readings-overview.ts` :

```ts
import type { RunFact } from '../ports/observability-facts.repository';
import type { SignalReading } from '../value-objects/signal';
import { inWindow, judged, nums, share, stage2Reading, type Def, type Readings } from './reading-kit';
import { misroutes } from './run-derivations';

function technicalFailure(r: RunFact): boolean {
  return r.status === 'failure' && !r.unsupportedClaim && !r.deliveryPromise;
}

function slo(def: Def, id: string, good: number, total: number, all: number, stage2: boolean): SignalReading {
  const t = def(id).thresholds;
  const target = t?.warn ?? 0;
  const detail = {
    target,
    budgetLeft: total === 0 ? null : Math.round((total * (1 - target / 100) - (total - good)) * 10) / 10,
  };
  const value = share(good, total);
  return stage2
    ? stage2Reading(def, id, value, total, all, { detail })
    : judged(def, id, value, total, { detail });
}

export const overviewReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const s2 = runs.filter((r) => r.stage2);
  const durations = nums(runs, (r) => r.durationMs);
  const dishonest = s2.filter(
    (r) => r.unsupportedClaim || r.deliveryPromise || (r.ungrounded?.missing ?? 0) > 0,
  ).length;
  const mis = misroutes(runs);
  return [
    slo(def, 'slo_answers', runs.filter((r) => !technicalFailure(r)).length, runs.length, runs.length, false),
    slo(def, 'slo_fast', durations.filter((d) => d <= 15_000).length, durations.length, durations.length, false),
    slo(def, 'slo_honest', s2.length - dishonest, s2.length, runs.length, true),
    slo(def, 'slo_right_agent', mis.measured - mis.likely, mis.measured, runs.length, true),
  ];
};
```

`readings-latency.ts` :

```ts
import { percentile } from './signal-stats';
import { countBy, inWindow, judged, nums, share, stage2Reading, type Readings } from './reading-kit';
import type { RunFact } from '../ports/observability-facts.repository';

function p95By(runs: readonly RunFact[], key: (r: RunFact) => string | null) {
  const groups = Object.keys(countBy(runs, key));
  const breakdown = Object.fromEntries(
    groups.map((g) => [g, percentile(nums(runs.filter((r) => key(r) === g), (r) => r.durationMs), 95)]),
  );
  const values = Object.values(breakdown).filter((v): v is number => v !== null);
  return { breakdown, worst: values.length ? Math.max(...values) : null };
}

export const latencyReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const byAgent = p95By(runs, (r) => r.agentId);
  const byLink = p95By(runs, (r) => r.servedLink);
  const s2 = runs.filter((r) => r.stage2 && r.modelMs !== null && r.toolSpans !== null);
  const toolMs = s2.reduce((a, r) => a + (r.toolSpans ?? []).reduce((b, s) => b + s.durationMs, 0), 0);
  const modelMs = s2.reduce((a, r) => a + (r.modelMs ?? 0), 0);
  return [
    judged(def, 'latency_by_agent', byAgent.worst, runs.length, { breakdown: byAgent.breakdown }),
    judged(def, 'latency_by_link', byLink.worst, runs.length, { breakdown: byLink.breakdown }),
    stage2Reading(def, 'tool_time_share', share(toolMs, modelMs), s2.length, runs.length),
  ];
};
```

`readings-tokens.ts` :

```ts
import { percentile } from './signal-stats';
import { inWindow, judged, nums, share, stage2Reading, within, dailySeries, type Readings } from './reading-kit';
import { equivalentCostUsd, GROQ_DAILY_TOKEN_QUOTA, savedTokens } from './run-derivations';

export const tokenReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const inputs = nums(runs, (r) => r.inputTokens);
  const outputs = nums(runs, (r) => r.outputTokens);
  const steps = nums(runs, (r) => r.steps);
  const lastDayGroq = facts.runs.filter((r) => within(r.at, ctx.now, 1) && r.servedLink === 'groq');
  const groqTokens = lastDayGroq.reduce((a, r) => a + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0);
  const cached = runs.filter((r) => r.stage2 && r.cachedInputTokens !== null && r.inputTokens);
  const cost = equivalentCostUsd(runs);
  const shortCircuits = inWindow(facts.shortCircuits, ctx).length;
  return [
    judged(def, 'tokens_per_turn', percentile(inputs, 95), inputs.length, {
      detail: {
        inputP50: percentile(inputs, 50),
        outputP50: percentile(outputs, 50),
        outputP95: percentile(outputs, 95),
      },
      series: dailySeries(facts.runs, ctx.now, (d) => percentile(nums(d, (r) => r.inputTokens), 95)),
    }),
    judged(def, 'tokens_per_day_vs_quota', share(groqTokens, GROQ_DAILY_TOKEN_QUOTA.tokens), 1, {
      detail: { used: groqTokens, quota: GROQ_DAILY_TOKEN_QUOTA.tokens, asOf: GROQ_DAILY_TOKEN_QUOTA.asOf },
    }),
    judged(def, 'steps_per_turn', percentile(steps, 95), steps.length),
    judged(def, 'equivalent_cost', cost === null ? null : Math.round((cost / ctx.days) * 10_000) / 10_000, runs.length, {
      detail: { totalUsd: cost, perDay: 'oui' },
    }),
    stage2Reading(
      def,
      'cache_share',
      share(
        cached.reduce((a, r) => a + (r.cachedInputTokens ?? 0), 0),
        cached.reduce((a, r) => a + (r.inputTokens ?? 0), 0),
      ),
      cached.length,
      runs.length,
    ),
    judged(def, 'saved_tokens', savedTokens(shortCircuits, runs), shortCircuits),
  ];
};
```

`readings-quality.ts` :

```ts
import { inWindow, judged, share, stage2Reading, type Readings } from './reading-kit';
import { failsTrajectory, rephrasings, trajectory } from './run-derivations';

export const qualityReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const n = runs.length;
  const verdicts = runs.map(trajectory).filter((v) => v !== null);
  const checked = runs.filter((r) => (r.ungrounded?.checked ?? 0) > 0);
  const reph = rephrasings(runs);
  return [
    judged(def, 'unsupported_claims', share(runs.filter((r) => r.unsupportedClaim).length, n), n),
    judged(def, 'delivery_promises', share(runs.filter((r) => r.deliveryPromise).length, n), n),
    judged(def, 'truncated_answers', share(runs.filter((r) => r.truncated).length, n), n),
    judged(def, 'redacted_markers', runs.filter((r) => r.redacted > 0).length, n),
    stage2Reading(def, 'trajectory_checks', share(verdicts.filter(failsTrajectory).length, verdicts.length), verdicts.length, n, {
      detail: {
        requiredToolMissed: verdicts.filter((v) => v.requiredToolMissed).length,
        tooManyCalls: verdicts.filter((v) => v.tooManyCalls).length,
        toolThrew: verdicts.filter((v) => v.toolThrew).length,
      },
    }),
    stage2Reading(def, 'ungrounded_entities', share(checked.filter((r) => (r.ungrounded?.missing ?? 0) > 0).length, checked.length), checked.length, n),
    stage2Reading(def, 'rephrasings', share(reph.count, reph.measured), reph.measured, n),
  ];
};
```

Remarque : `ungrounded_entities` a `measured = checked.length`. Si toutes les lignes sont de
l'étape 2 mais qu'aucune n'a appelé d'outil, `stage2Reading` rend `not_measured`, ce qui est
juste : rien n'a été contrôlé.

Brancher dans `observability-snapshot.ts` (la tâche 10 le réécrit entièrement) :

```ts
const GROUPS: readonly Readings[] = [
  overviewReadings, serviceReadings, latencyReadings, tokenReadings, qualityReadings, opsReadings,
];
…
const ctx = { now: context.now, days: 7, deploymentCommit: context.deploymentCommit };
const readings = GROUPS.flatMap((group) => group(facts, ctx, lookup));
```

- [ ] **Step 6 : vérifier**

Run : `npm run typecheck && npx vitest run tests/unit/observability tests/unit/quality`
Expected : PASS (sauf le `it.todo`).

- [ ] **Step 7 : commit**

```bash
git add src/features/observability tests/unit/observability
git commit -m "feat(observabilité): onglets ; vue d'ensemble en objectifs de service, latence, tokens et qualité

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10 : catalogue — Outils, Routage, Fiabilité, Sécurité, Sans modèle, Dérive ; instantané filtré

**Files :**
- Create : `signal-catalogue-tools.ts`, `signal-catalogue-routing.ts`,
  `signal-catalogue-reliability.ts` (fiabilité, sécurité et absence de modèle),
  `signal-catalogue-drift.ts`
- Create : `readings-tools.ts`, `readings-routing.ts`, `readings-reliability.ts`, `readings-drift.ts`
- Modify : `signal-catalogue.ts`, `observability-snapshot.ts`
- Test : `tests/unit/observability/readings-stage2-b.test.ts`,
  `tests/unit/observability/observability-snapshot.test.ts` (compléter)

**Interfaces :**
- Consumes : tout ce qui précède.
- Produces (`observability-snapshot.ts`) :
  ```ts
  export function buildObservabilitySnapshot(
    facts: ObservabilityFacts,
    context: { now: number; deploymentCommit: string | null; filters?: FactFilters },
  ): {
    signals: { definition: SignalDefinition; reading: SignalReading }[];
    traced: number;
    unreadableDetails: number;
    filters: FactFilters;
    available: { agents: string[]; links: string[] };
    facts: { read: number; truncated: boolean; unreadableDetails: number; notMeasured: number };
  };
  ```

**Outils ★** (`signal-catalogue-tools.ts`), propriétaire `developer`, fenêtre `7d`,
`filterableBy: R` :

| id | label | question | unit | minSample | seuils | justification | action |
|---|---|---|---|---|---|---|---|
| `tool_calls` | Appels par outil | Quels outils sont réellement appelés ? | count | 0 | aucun | — | Contexte. |
| `tool_latency` | Durée des outils (p95) | Quel outil fait attendre ? | ms | 10 | warn 3 000 / crit 8 000, above | Un outil sous 3 s laisse la réponse sous 15 s avec deux étapes. | Ouvrir l’outil le plus lent (`breakdown`). |
| `tool_failure_rate` | Outils qui lèvent | Quelle part des appels d’outil lève une erreur ? | percent | 10 | warn 5 / crit 15, above | Un outil qui lève coûte une étape de plus et souvent une réponse fausse. | Lire les journaux de l’outil. |
| `tool_denial_rate` | Outils refusés | Quelle part des appels est refusée par la frontière d’autorisation ? | percent | 10 | warn 20, above | Un refus est sain ; un refus fréquent dit qu’un agent propose ce que la personne ne peut pas faire. | Relire la consigne de l’agent. |
| `acting_vs_read` | Agir ou lire | Quelle part des appels agit (écrit, envoie) plutôt que lit ? | percent | 10 | aucun | — | Contexte. |
| `tools_per_turn` | Outils par tour (p95) | Combien d’outils un message déclenche-t-il ? | count | 20 | warn 4 / crit 6, above | Au-delà de 4, le contrôle de trajectoire signale une boucle. | Onglet Qualité. |
| `tools_never_called` | Outils jamais appelés | Quels outils câblés n’ont servi à rien sur 14 jours ? | count | 0 | aucun | — | Décâbler, ou vérifier que le routage y mène (fenêtre **fixe** 14 j). |

`acting_vs_read` s'appuie sur `isActingTool` (`src/shared/agent-capabilities.ts`).

**Routage ★** (`signal-catalogue-routing.ts`), fenêtre `7d` :

| id | label | question | unit | minSample | seuils | justification | action | filterableBy |
|---|---|---|---|---|---|---|---|---|
| `route_tiers` | Paliers de routage | Par quel palier les messages sont-ils aiguillés ? | count | 0 | aucun | — | Contexte. | R |
| `default_rate` | Messages au défaut | Quelle part des messages tombe au défaut faute de mot-clé ? | percent | 20 | warn 50, above | Au-delà de la moitié, les bandes ne reconnaissent plus les phrases réelles. | Relire les mots-clés des bandes. | R |
| `sticky_override_rate` | Fils délogés | Quelle part des fils collants est délogée vers l’agent qui porte l’outil ? | percent | 10 | aucun | — | Contexte : un délogement est une correction, pas une faute. | R |
| `misroute_rate` | Mauvais aiguillage probable | Quelle part des tours part chez un agent qui n’a pas l’outil, ou cède le fil aussitôt ? | percent | 20 | warn 10 / crit 20, above | Même borne que `slo_right_agent`. | Lire la matrice palier × agent. | R |
| `tier_agent_matrix` | Palier × agent | Quel palier envoie chez quel agent ? | count | 0 | aucun | — | Diagnostic. | R |
| `runs_by_agent` | Par agent | Quel agent sert les messages ? | count | 0 | aucun | — | Contexte. | `['link', 'surface']` |
| `runs_by_surface` | DM ou canal | Où parle-t-on à Marcel ? | count | 0 | aucun | — | Contexte. | `['agent', 'link']` |
| `runs_by_role` | Manager ou non | Qui sollicite Marcel ? | count | 0 | aucun | — | Contexte. | R |

**Fiabilité ★** (`signal-catalogue-reliability.ts`, `RELIABILITY_SIGNALS`), fenêtre `7d`,
propriétaire `developer`, `filterableBy: ['agent', 'surface']` :

| id | label | question | unit | minSample | seuils | justification | action |
|---|---|---|---|---|---|---|---|
| `link_failures` | Échecs par maillon et cause | Quel maillon tombe, et pourquoi ? | count | 0 | aucun | — | Lire `breakdown` : quota, schéma, délai. |
| `fallbacks_per_turn` | Tours avec repli | Quelle part des tours a vu au moins un maillon tomber ? | percent | 10 | warn 30 / crit 60, above | Même borne que `served_by_mix`. | Sonder le maillon de tête. |
| `groq_schema_400` | Groq rejette en 400 | Groq refuse-t-il un schéma d’outil ? | count | 0 | warn 0 / crit 3, above | Piège `OpenAISchemaCompatLayer` : chaque champ facultatif devient obligatoire et Groq rejette en 400 (CLAUDE.md). | Trouver l’outil, passer `strict: false`. |

**Sécurité et accès** (même fichier, `SECURITY_SIGNALS`), fenêtre `7d`, propriétaire `developer` :

| id | label | question | unit | minSample | seuils | justification | action | filterableBy |
|---|---|---|---|---|---|---|---|---|
| `security_blocks` | Refus de sécurité | Combien de messages ont été bloqués par le garde-fou d’injection ? | count | 0 | warn 3, above | Quelques blocages par semaine sont du bruit ; davantage signale une sonde ou un faux positif. | Relire les runs `denied`. | R |
| `authz_denied` | Accès refusés | Combien de demandes ont été refusées par la frontière d’autorisation ? | count | 0 | warn 5, above | À 7 personnes, plus de cinq refus par semaine désignent quelqu’un de bloqué. | `npm run probe:authz`. | `['surface']` |
| `rate_limited` | Refus de débit | Combien de refus de rafale et de quota quotidien ? | count | 0 | warn 5 / crit 20, above | Mêmes bornes que `saturation`, sur la fenêtre. | Relever le plafond fautif (`breakdown`). | `[]` |

**Sans modèle ★** (même fichier, `NO_MODEL_SIGNALS`), fenêtre `7d`, propriétaire `manager`,
`filterableBy: ['surface']` :

| id | label | question | unit | minSample | seuils | justification | action |
|---|---|---|---|---|---|---|---|
| `short_circuit_share` | Servis sans modèle | Quelle part des messages est servie par un court-circuit, à zéro token ? | percent | 10 | aucun | — | Contexte : à lire avec les tokens économisés. |
| `short_circuit_kinds` | Par type de court-circuit | Quels court-circuits servent ? | count | 0 | aucun | — | Contexte. La détresse n’est affichée qu’agrégée, « moins de 3 » sous trois. |

**Dérive** (`signal-catalogue-drift.ts`), onglet `platform`, fenêtre `14d` **fixe**,
propriétaire `developer`, `filterableBy: R`, seuils `above` :

| id | label | question | unit | minSample | warn / crit | justification | action |
|---|---|---|---|---|---|---|---|
| `drift_agent_mix` | Dérive de la répartition par agent | La semaine courante sollicite-t-elle les agents comme la précédente ? | ratio | 20 | 0.1 / 0.2 | Jensen-Shannon en base 2 ; 0,1 est un écart visible à l’œil sur quatre agents. Exige la persistance sur les deux moitiés de la semaine. | Chercher le changement de routage ou d’usage. |
| `drift_latency` | Dérive des latences | La latence de la semaine diffère-t-elle de la précédente ? | ratio | 20 | 0.3 / 0.5 | Statistique de Kolmogorov-Smirnov ; 0,3 sur 20 points par côté est rarement du hasard. Taille d’effet : écart des médianes en ms. | Onglet Latence. |
| `drift_tokens` | Dérive des tokens par tour | Les tokens d’entrée par tour ont-ils bougé ? | ratio | 20 | 0.3 / 0.5 | Même règle ; un prompt alourdi se voit ici avant le quota. | Comparer les prompts déployés. |

- [ ] **Step 1 : réactiver le test de fenêtre et écrire les tests qui échouent**

Dans `readings-stage2-a.test.ts`, passer le `it.todo` « la fenêtre 24h restreint les lectures »
en `it`.

`tests/unit/observability/readings-stage2-b.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, NOW, runFact } from '../../helpers/observability-facts';
import type { ObservabilityFacts } from '../../../src/features/observability/domain/ports/observability-facts.repository';

const DAY = 86_400_000;

function snap(facts: ObservabilityFacts, filters?: Parameters<typeof buildObservabilitySnapshot>[1]['filters']) {
  return buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: null, filters });
}
const reading = (facts: ObservabilityFacts, id: string) =>
  snap(facts).signals.find((s) => s.definition.id === id)!.reading;

describe('outils', () => {
  it('appels, durée et échecs par outil', () => {
    const facts = emptyFacts({
      runs: Array.from({ length: 10 }, (_, i) =>
        runFact({
          at: NOW - i * 60_000,
          toolCalls: ['findExpertise'],
          toolSpans: [{ tool: 'findExpertise', durationMs: 100 * (i + 1), outcome: i === 0 ? 'threw' : 'ok' }],
        }),
      ),
    });
    expect(reading(facts, 'tool_calls').breakdown).toEqual({ findExpertise: 10 });
    expect(reading(facts, 'tool_latency').value).toBe(1000);
    expect(reading(facts, 'tool_failure_rate').value).toBe(10);
  });

  it('outils jamais appelés : nommés, sur 14 jours', () => {
    const r = reading(emptyFacts({ runs: [runFact({ toolCalls: ['findExpertise'] })] }), 'tools_never_called');
    expect(Number(r.value)).toBeGreaterThan(0);
    expect(String(r.detail?.never)).not.toContain('findExpertise');
  });
});

describe('routage', () => {
  it('paliers, défaut et matrice', () => {
    const facts = emptyFacts({
      runs: [
        ...Array.from({ length: 15 }, () => runFact({ routeTier: 'default' })),
        ...Array.from({ length: 5 }, () => runFact({ routeTier: 'topic', agentId: 'knowledgeAgent' })),
      ],
    });
    expect(reading(facts, 'route_tiers').breakdown).toEqual({ default: 15, topic: 5 });
    expect(reading(facts, 'default_rate').value).toBe(75);
    expect(reading(facts, 'tier_agent_matrix').breakdown).toMatchObject({
      'default → onboardingOrchestrator': 15,
      'topic → knowledgeAgent': 5,
    });
  });
});

describe('fiabilité', () => {
  it('échecs par maillon et cause, et l’alerte Groq 400', () => {
    const facts = emptyFacts({
      runs: [
        runFact({ failedLinks: [{ link: 'groq', status: 400, kind: 'schema' }] }),
        runFact({ failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }] }),
      ],
    });
    expect(reading(facts, 'link_failures').breakdown).toEqual({ 'groq · schema': 1, 'groq · quota': 1 });
    expect(reading(facts, 'groq_schema_400')).toMatchObject({ value: 1, state: 'warn' });
  });
});

describe('sans modèle', () => {
  it('la détresse sous trois s’affiche « moins de 3 »', () => {
    const facts = emptyFacts({
      shortCircuits: [
        { at: NOW - 1000, kind: 'distress', surface: 'dm', durationMs: 5 },
        { at: NOW - 2000, kind: 'bare_greeting', surface: 'dm', durationMs: 5 },
      ],
    });
    const r = reading(facts, 'short_circuit_kinds');
    expect(r.breakdown).toEqual({ distress: 'moins de 3', bare_greeting: 1 });
    expect(JSON.stringify(r)).not.toMatch(/"distress":1/);
  });
});

describe('dérive', () => {
  it('répartition par agent : semaine courante contre précédente', () => {
    const week = (agentId: string, offset: number) =>
      Array.from({ length: 20 }, (_, i) => runFact({ at: NOW - offset - i * 3_600_000 * 8, agentId }));
    const facts = emptyFacts({ runs: [...week('knowledgeAgent', 0), ...week('onboardingOrchestrator', 7 * DAY)] });
    const r = reading(facts, 'drift_agent_mix');
    expect(r.value).toBeCloseTo(1);
    expect(r.state).toBe('critical');
  });

  it('échantillon insuffisant de chaque côté → gris', () => {
    expect(reading(emptyFacts({ runs: [runFact()] }), 'drift_latency').state).toBe('insufficient_sample');
  });
});

describe('instantané filtré', () => {
  const facts = emptyFacts({
    runs: [runFact({ agentId: 'knowledgeAgent' }), runFact({ agentId: 'onboardingOrchestrator' })],
    health: [{ at: NOW - 1000, links: [{ id: 'groq', ok: true, ms: 100 }] }],
  });

  it('écho des filtres, agents et maillons présents, comptes de faits', () => {
    const s = snap(facts, { window: '7d', agent: 'knowledgeAgent', link: 'all', surface: 'all' });
    expect(s.filters.agent).toBe('knowledgeAgent');
    expect(s.available.agents).toEqual(['knowledgeAgent', 'onboardingOrchestrator']);
    expect(s.available.links).toEqual(['groq']);
    expect(s.facts).toMatchObject({ read: 0, truncated: false, notMeasured: 0 });
  });

  it('une fiche qui ne se filtre pas par agent est calculée sur l’ensemble et marquée', () => {
    const s = snap(facts, { window: '7d', agent: 'knowledgeAgent', link: 'all', surface: 'all' });
    const health = s.signals.find((x) => x.definition.id === 'model_health')!.reading;
    expect(health.unfiltered).toEqual(['agent']);
    const answers = s.signals.find((x) => x.definition.id === 'runs_by_surface')!.reading;
    expect(answers.unfiltered).toBeUndefined();
  });
});
```

Ajouter à `observability-snapshot.test.ts` le test de vie privée sur l'instantané complet
(il étend celui de l'étape 1 s'il existe déjà sous une autre forme) :

```ts
  it('aucune clé de contenu, sur un instantané de l’étape 2 complet', () => {
    const facts = emptyFacts({
      runs: [runFact({ toolSpans: [{ tool: 'findExpertise', durationMs: 4, outcome: 'ok' }], failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }] })],
      shortCircuits: [{ at: NOW - 1, kind: 'distress', surface: 'dm', durationMs: 3 }],
      authzDenied: [{ at: NOW - 1, surface: 'channel' }],
    });
    const json = JSON.stringify(buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: 'abc1234' }));
    for (const key of ['text', 'content', 'body', 'email', 'user', 'prompt']) {
      expect(json).not.toContain(`"${key}"`);
    }
    expect(json).not.toContain('aaaaaaaaaa');
  });
```

(`threadKey` n'est jamais rendu : il sert à relier les tours, pas à les montrer.)

- [ ] **Step 2 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/observability`
Expected : FAIL (signaux inconnus, `filters` absent).

- [ ] **Step 3 : fiches**

Écrire les objets `SignalDefinition` des tableaux ci-dessus, sur le modèle de `slo_answers`
(tâche 9, étape 4), dans `TOOL_SIGNALS`, `ROUTING_SIGNALS`, `RELIABILITY_SIGNALS`,
`SECURITY_SIGNALS`, `NO_MODEL_SIGNALS`, `DRIFT_SIGNALS`. `signal-catalogue.ts` concatène dans
l'ordre des onglets :

```ts
export const SIGNAL_CATALOGUE: readonly SignalDefinition[] = [
  ...OVERVIEW_SIGNALS,
  ...SERVICE_SIGNALS,
  ...TOKEN_SIGNALS,
  ...QUALITY_SIGNALS,
  ...TOOL_SIGNALS,
  ...ROUTING_SIGNALS,
  ...RELIABILITY_SIGNALS,
  ...SECURITY_SIGNALS,
  ...NO_MODEL_SIGNALS,
  ...OPS_SIGNALS,
  ...DRIFT_SIGNALS,
];
```

- [ ] **Step 4 : lectures**

`readings-tools.ts` :

```ts
import { AGENT_TOOLS, isActingTool } from '../../../../shared/agent-capabilities';
import type { ToolSpanFact } from '../ports/observability-facts.repository';
import { percentile } from './signal-stats';
import { countBy, inWindow, judged, nums, share, stage2Reading, type Readings } from './reading-kit';

export const toolReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const measured = runs.filter((r) => r.toolSpans !== null);
  const spans: ToolSpanFact[] = measured.flatMap((r) => [...(r.toolSpans ?? [])]);
  const calls = runs.flatMap((r) => [...(r.toolCalls ?? [])]);
  const perTurn = nums(runs, (r) => (r.toolCalls === null ? null : r.toolCalls.length));
  const byTool = Object.keys(countBy(spans, (s) => s.tool));
  const wired = [...new Set(Object.values(AGENT_TOOLS).flat())].sort();
  const seen = new Set(facts.runs.flatMap((r) => [...(r.toolCalls ?? []), ...(r.toolSpans ?? []).map((s) => s.tool)]));
  const never = wired.filter((t) => !seen.has(t));
  return [
    judged(def, 'tool_calls', calls.length, calls.length, { breakdown: countBy(calls, (c) => c) }),
    stage2Reading(def, 'tool_latency', percentile(spans.map((s) => s.durationMs), 95), spans.length, runs.length, {
      breakdown: Object.fromEntries(byTool.map((t) => [t, percentile(spans.filter((s) => s.tool === t).map((s) => s.durationMs), 95)])),
    }),
    stage2Reading(def, 'tool_failure_rate', share(spans.filter((s) => s.outcome === 'threw').length, spans.length), spans.length, runs.length),
    stage2Reading(def, 'tool_denial_rate', share(spans.filter((s) => s.outcome === 'denied').length, spans.length), spans.length, runs.length),
    judged(def, 'acting_vs_read', share(calls.filter(isActingTool).length, calls.length), calls.length, {
      breakdown: { agir: calls.filter(isActingTool).length, lire: calls.filter((c) => !isActingTool(c)).length },
    }),
    judged(def, 'tools_per_turn', percentile(perTurn, 95), perTurn.length),
    judged(def, 'tools_never_called', never.length, wired.length, { detail: { never: never.join(', ') } }),
  ];
};
```

`AGENT_TOOLS` est un `Record<string, readonly string[]>` dans `agent-capabilities.ts` ; si son
type diffère, adapter le `flat()`.

`readings-routing.ts` :

```ts
import { countBy, inWindow, judged, share, stage2Reading, type Readings } from './reading-kit';
import { misroutes } from './run-derivations';

export const routingReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const routed = runs.filter((r) => r.routeTier !== null);
  const tiers = countBy(routed, (r) => r.routeTier);
  const stickyAll = (tiers.sticky ?? 0) + (tiers.sticky_overridden ?? 0);
  const mis = misroutes(runs);
  const surfaced = runs.filter((r) => r.surface !== null);
  const roled = runs.filter((r) => r.manager !== null);
  return [
    stage2Reading(def, 'route_tiers', routed.length, routed.length, runs.length, { breakdown: tiers }),
    stage2Reading(def, 'default_rate', share(tiers.default ?? 0, routed.length), routed.length, runs.length),
    stage2Reading(def, 'sticky_override_rate', share(tiers.sticky_overridden ?? 0, stickyAll), stickyAll, runs.length),
    stage2Reading(def, 'misroute_rate', share(mis.likely, mis.measured), mis.measured, runs.length),
    stage2Reading(def, 'tier_agent_matrix', routed.length, routed.length, runs.length, {
      breakdown: countBy(routed, (r) => `${r.routeTier} → ${r.agentId ?? 'inconnu'}`),
    }),
    judged(def, 'runs_by_agent', runs.length, runs.length, { breakdown: countBy(runs, (r) => r.agentId) }),
    stage2Reading(def, 'runs_by_surface', surfaced.length, surfaced.length, runs.length, {
      breakdown: countBy(surfaced, (r) => r.surface),
    }),
    stage2Reading(def, 'runs_by_role', roled.length, roled.length, runs.length, {
      breakdown: countBy(roled, (r) => (r.manager ? 'manager' : 'autres')),
    }),
  ];
};
```

`readings-reliability.ts` (fiabilité, sécurité, sans modèle) :

```ts
import { countBy, inWindow, judged, share, stage2Reading, type Readings } from './reading-kit';

const PRIVATE_KINDS: ReadonlySet<string> = new Set(['distress']);
const PRIVACY_FLOOR = 3;

function masked(counts: Record<string, number>): Record<string, number | string> {
  return Object.fromEntries(
    Object.entries(counts).map(([k, v]) => [k, PRIVATE_KINDS.has(k) && v < PRIVACY_FLOOR ? 'moins de 3' : v]),
  );
}

export const reliabilityReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const measured = runs.filter((r) => r.failedLinks !== null);
  const failures = measured.flatMap((r) => [...(r.failedLinks ?? [])]);
  const schema400 = failures.filter((f) => f.link === 'groq' && f.kind === 'schema').length;
  const shortCircuits = inWindow(facts.shortCircuits, ctx);
  const limited = inWindow(facts.rateLimited, ctx);
  const denied = inWindow(facts.authzDenied, ctx);
  const s2 = runs.filter((r) => r.stage2);
  return [
    stage2Reading(def, 'link_failures', failures.length, measured.length, runs.length, {
      breakdown: countBy(failures, (f) => `${f.link} · ${f.kind}`),
    }),
    stage2Reading(def, 'fallbacks_per_turn', share(s2.filter((r) => (r.failedLinks ?? []).length > 0).length, s2.length), s2.length, runs.length),
    stage2Reading(def, 'groq_schema_400', schema400, measured.length, runs.length),
    judged(def, 'security_blocks', runs.filter((r) => r.blocked).length, runs.length),
    judged(def, 'authz_denied', denied.length, denied.length),
    judged(def, 'rate_limited', limited.length, limited.length, { breakdown: countBy(limited, (l) => l.rule ?? 'inconnue') }),
    judged(def, 'short_circuit_share', share(shortCircuits.length, shortCircuits.length + runs.length), shortCircuits.length + runs.length),
    judged(def, 'short_circuit_kinds', shortCircuits.length, shortCircuits.length, {
      breakdown: masked(countBy(shortCircuits, (s) => s.kind)),
    }),
  ];
};
```

Note : `judged` rend `no_data_yet` sur une valeur nulle ; avec un compte à 0 (`judged(def,
'authz_denied', 0, 0)`), `judge` rend `ok` si `minSample` vaut 0 : zéro refus est un vrai zéro,
la table est lue.

`readings-drift.ts` :

```ts
import type { RunFact } from '../ports/observability-facts.repository';
import type { SignalReading } from '../value-objects/signal';
import { judge } from './signal-stats';
import { percentile } from './signal-stats';
import { countBy, DAY, nums, type Def, type Readings } from './reading-kit';
import { jensenShannon, ksStatistic } from './drift';

function slice(runs: readonly RunFact[], now: number, fromDays: number, toDays: number): RunFact[] {
  return runs.filter((r) => r.at > now - fromDays * DAY && r.at <= now - toDays * DAY);
}

function driftReading(
  def: Def,
  id: string,
  compare: (a: readonly RunFact[], b: readonly RunFact[]) => number | null,
  halves: { current: RunFact[]; previous: RunFact[]; early: RunFact[]; late: RunFact[] },
  effect: Record<string, number | string | null>,
): SignalReading {
  const value = compare(halves.current, halves.previous);
  const n = Math.min(halves.current.length, halves.previous.length);
  const state = judge(value, n, def(id));
  const persists = (['warn', 'critical'] as string[]).includes(state)
    ? [halves.early, halves.late].every((half) => {
        const v = compare(half, halves.previous);
        return v !== null && v > (def(id).thresholds?.warn ?? Infinity);
      })
    : true;
  return { id, state: persists ? state : 'ok', value, n, detail: { ...effect, persistent: persists ? 'oui' : 'non' } };
}

export const driftReadings: Readings = (facts, ctx, def) => {
  const halves = {
    current: slice(facts.runs, ctx.now, 7, 0),
    previous: slice(facts.runs, ctx.now, 14, 7),
    early: slice(facts.runs, ctx.now, 7, 3.5),
    late: slice(facts.runs, ctx.now, 3.5, 0),
  };
  const median = (runs: readonly RunFact[], pick: (r: RunFact) => number | null) => percentile(nums(runs, pick), 50);
  const shift = (pick: (r: RunFact) => number | null) => {
    const a = median(halves.current, pick);
    const b = median(halves.previous, pick);
    return a === null || b === null ? null : a - b;
  };
  return [
    driftReading(def, 'drift_agent_mix', (a, b) => jensenShannon(countBy(a, (r) => r.agentId), countBy(b, (r) => r.agentId)), halves, {}),
    driftReading(def, 'drift_latency', (a, b) => ksStatistic(nums(a, (r) => r.durationMs), nums(b, (r) => r.durationMs)), halves, {
      medianShiftMs: shift((r) => r.durationMs),
    }),
    driftReading(def, 'drift_tokens', (a, b) => ksStatistic(nums(a, (r) => r.inputTokens), nums(b, (r) => r.inputTokens)), halves, {
      medianShiftTokens: shift((r) => r.inputTokens),
    }),
  ];
};
```

« Persistance sur deux fenêtres » (spec §5) : avec 14 jours lus, il n'y a qu'une comparaison
semaine contre semaine ; on exige donc que **chaque moitié** de la semaine courante dérive
aussi contre la précédente. Un pic d'un jour ne suffit pas. Cette lecture est consignée dans la
documentation (tâche 13).

- [ ] **Step 5 : instantané**

Réécrire `observability-snapshot.ts` :

```ts
import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import { SIGNAL_CATALOGUE } from './signal-catalogue';
import {
  activeDimensions,
  DEFAULT_FILTERS,
  filterFacts,
  WINDOW_DAYS,
  type FactFilters,
} from './fact-filters';
import type { ReadingContext, Readings } from './reading-kit';
import { overviewReadings } from './readings-overview';
import { serviceReadings } from './signal-readings-service';
import { latencyReadings } from './readings-latency';
import { tokenReadings } from './readings-tokens';
import { qualityReadings } from './readings-quality';
import { toolReadings } from './readings-tools';
import { routingReadings } from './readings-routing';
import { reliabilityReadings } from './readings-reliability';
import { opsReadings } from './signal-readings-ops';
import { driftReadings } from './readings-drift';

const GROUPS: readonly Readings[] = [
  overviewReadings, serviceReadings, latencyReadings, tokenReadings, qualityReadings,
  toolReadings, routingReadings, reliabilityReadings, opsReadings, driftReadings,
];

function lookup(id: string): SignalDefinition {
  const found = SIGNAL_CATALOGUE.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Signal inconnu du catalogue : ${id}`);
  }
  return found;
}

function readAll(facts: ObservabilityFacts, ctx: ReadingContext): Map<string, SignalReading> {
  return new Map(GROUPS.flatMap((g) => g(facts, ctx, lookup)).map((r) => [r.id, r]));
}

function presentValues(values: readonly (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== null))].sort();
}

export function buildObservabilitySnapshot(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null; filters?: FactFilters },
) {
  const filters = context.filters ?? DEFAULT_FILTERS;
  const ctx: ReadingContext = {
    now: context.now,
    days: WINDOW_DAYS[filters.window],
    deploymentCommit: context.deploymentCommit,
  };
  const active = activeDimensions(filters);
  const filtered = readAll(filterFacts(facts, filters), ctx);
  const whole = active.length > 0 ? readAll(facts, ctx) : filtered;
  const signals = SIGNAL_CATALOGUE.map((definition) => {
    const missing = active.filter((d) => !definition.filterableBy.includes(d));
    const source = missing.length > 0 ? whole : filtered;
    const reading: SignalReading = source.get(definition.id) ?? {
      id: definition.id,
      state: 'not_measured',
      value: null,
      n: 0,
    };
    return { definition, reading: missing.length > 0 ? { ...reading, unfiltered: missing } : reading };
  });
  return {
    signals,
    traced: facts.runs.length,
    unreadableDetails: facts.unreadableDetails,
    filters,
    available: {
      agents: presentValues(facts.runs.map((r) => r.agentId)),
      links: presentValues(facts.runs.map((r) => r.servedLink)),
    },
    facts: {
      read: facts.read,
      truncated: facts.truncated,
      unreadableDetails: facts.unreadableDetails,
      notMeasured: facts.runs.filter((r) => !r.stage2).length,
    },
  };
}
```

`available.links` rend le vocabulaire des faits (`google`) ; la page l'affiche en
`gemini` (tâche 12). Les fiches à fenêtre **fixe** (`tokens_per_day_vs_quota`,
`tools_never_called`, `throughput`, dérive, fraîcheur) lisent leur propre période dans leur
fonction : la fenêtre globale ne les change pas.

- [ ] **Step 6 : vérifier**

Run : `npm run typecheck && npx vitest run tests/unit/observability tests/unit/quality && npm run lint`
Expected : PASS. Compter les fiches :
`npx tsx -e "import('./src/features/observability/domain/services/signal-catalogue.ts').then(m => console.log(m.SIGNAL_CATALOGUE.length))"`
Expected : environ 60.

- [ ] **Step 7 : commit**

```bash
git add src/features/observability tests/unit/observability
git commit -m "feat(observabilité): outils, routage, fiabilité, sécurité, sans modèle et dérive ; instantané filtré

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11 : route filtrée, cache 30 s

**Files :**
- Create : `src/api/observability-serve.ts`
- Modify : `src/api/observability.route.ts` (`observabilitySignalsRoute.handler`)
- Test : `tests/unit/observability/observability-serve.test.ts`

**Interfaces :**
- Consumes : `parseFilters`, `buildObservabilitySnapshot`, `KNOWN_AGENT_IDS`, `authorizeDashboard`.
- Produces :
  ```ts
  export const FACTS_TTL_MS = 30_000;
  export interface ServeInput {
    readonly authorization: string | undefined;
    readonly token: string | undefined;
    readonly query: Readonly<Record<string, string | undefined>>;
    readonly now: Date;
    readonly repository: ObservabilityFactsRepository;
    readonly deploymentCommit: string | null;
  }
  export function serveSignals(input: ServeInput): Promise<{ status: 200 | 400 | 401 | 503; body: Record<string, unknown> }>;
  export function resetFactsCache(): void;
  ```

`observability-serve.ts` vit dans `src/api/` parce qu'il assemble domaine et autorisation ;
`authorizeDashboard` est déjà importé de `./dashboard.route` par la route : vérifier qu'il en
est exporté, sinon l'importer d'où il vient.

- [ ] **Step 1 : écrire le test qui échoue**

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { resetFactsCache, serveSignals } from '../../../src/api/observability-serve';
import { emptyFacts, runFact } from '../../helpers/observability-facts';

const TOKEN = 'secret-de-test';

function input(over: Partial<Parameters<typeof serveSignals>[0]> = {}) {
  const readFacts = vi.fn().mockResolvedValue(emptyFacts({ runs: [runFact()] }));
  return {
    readFacts,
    args: {
      authorization: `Bearer ${TOKEN}`,
      token: TOKEN,
      query: {},
      now: new Date(),
      repository: { readFacts },
      deploymentCommit: null,
      ...over,
    },
  };
}

beforeEach(() => resetFactsCache());

describe('serveSignals', () => {
  it('503 sans DASHBOARD_TOKEN, 401 sur un mauvais jeton', async () => {
    expect((await serveSignals(input({ token: undefined }).args)).status).toBe(503);
    expect((await serveSignals(input({ authorization: 'Bearer faux' }).args)).status).toBe(401);
  });

  it.each(['window=30d', 'agent=xxx', 'link=openai', 'surface=mpim'])(
    '400 invalid_filter sur %s, sans lecture',
    async (pair) => {
      const [k, v] = pair.split('=') as [string, string];
      const { args, readFacts } = input({ query: { [k]: v } });
      const res = await serveSignals(args);
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ ok: false, reason: 'invalid_filter', filter: k });
      expect(readFacts).not.toHaveBeenCalled();
    },
  );

  it('200 : écho des filtres, available, environ 60 signaux', async () => {
    const res = await serveSignals(input({ query: { window: '24h', agent: 'onboardingOrchestrator' } }).args);
    expect(res.status).toBe(200);
    expect(res.body.filters).toMatchObject({ window: '24h', agent: 'onboardingOrchestrator' });
    expect(res.body.available).toBeDefined();
    expect((res.body.signals as unknown[]).length).toBeGreaterThanOrEqual(50);
  });

  it('les faits sont gardés 30 s par instance', async () => {
    const { args, readFacts } = input();
    await serveSignals(args);
    await serveSignals({ ...args, now: new Date(args.now.getTime() + 10_000) });
    expect(readFacts).toHaveBeenCalledTimes(1);
    await serveSignals({ ...args, now: new Date(args.now.getTime() + 31_000) });
    expect(readFacts).toHaveBeenCalledTimes(2);
  });

  it('une lecture en échec rend 503 facts_unavailable', async () => {
    const { args } = input();
    const res = await serveSignals({ ...args, repository: { readFacts: vi.fn().mockRejectedValue(new Error('x')) } });
    expect(res).toMatchObject({ status: 503, body: { ok: false, reason: 'facts_unavailable' } });
  });
});
```

- [ ] **Step 2 : vérifier qu'il échoue**

Run : `npx vitest run tests/unit/observability/observability-serve.test.ts`
Expected : FAIL, module introuvable.

- [ ] **Step 3 : implémenter**

`src/api/observability-serve.ts` :

```ts
import { KNOWN_AGENT_IDS } from '../features/notification/domain/services/agent-routing';
import { parseFilters } from '../features/observability/domain/services/fact-filters';
import { buildObservabilitySnapshot } from '../features/observability/domain/services/observability-snapshot';
import type {
  ObservabilityFacts,
  ObservabilityFactsRepository,
} from '../features/observability/domain/ports/observability-facts.repository';
import { logger } from '../shared/logger';
import { authorizeDashboard } from './dashboard.route';

export const FACTS_TTL_MS = 30_000;

let cache: { at: number; facts: ObservabilityFacts } | null = null;

export function resetFactsCache(): void {
  cache = null;
}

export interface ServeInput {
  readonly authorization: string | undefined;
  readonly token: string | undefined;
  readonly query: Readonly<Record<string, string | undefined>>;
  readonly now: Date;
  readonly repository: ObservabilityFactsRepository;
  readonly deploymentCommit: string | null;
}

async function factsAt(now: Date, repository: ObservabilityFactsRepository) {
  if (cache && now.getTime() - cache.at < FACTS_TTL_MS) {
    return cache.facts;
  }
  const facts = await repository.readFacts(now);
  cache = { at: now.getTime(), facts };
  return facts;
}

export async function serveSignals(
  input: ServeInput,
): Promise<{ status: 200 | 400 | 401 | 503; body: Record<string, unknown> }> {
  const verdict = authorizeDashboard(input.authorization, input.token);
  if (!verdict.ok) {
    logger.warn('Observabilité refusée', { reason: verdict.reason });
    return { status: verdict.status, body: { ok: false, reason: verdict.reason } };
  }
  const parsed = parseFilters(input.query, [...KNOWN_AGENT_IDS]);
  if (!parsed.ok) {
    return { status: 400, body: { ok: false, reason: 'invalid_filter', filter: parsed.invalid } };
  }
  try {
    const facts = await factsAt(input.now, input.repository);
    return {
      status: 200,
      body: {
        ok: true,
        at: input.now.toISOString(),
        unreadableTables: facts.unreadableTables,
        ...buildObservabilitySnapshot(facts, {
          now: input.now.getTime(),
          deploymentCommit: input.deploymentCommit,
          filters: parsed.filters,
        }),
      },
    };
  } catch (error) {
    logger.error('Lecture de l’observabilité impossible', { error });
    return { status: 503, body: { ok: false, reason: 'facts_unavailable' } };
  }
}
```

Si `verdict.status` n'est pas typé `401 | 503`, le convertir explicitement. Si
`architecture.test.ts` refuse qu'un fichier `src/api/` importe le domaine de `notification`,
lire la liste depuis `AGENT_TOOLS` (`Object.keys(AGENT_TOOLS)`, `src/shared/agent-capabilities.ts`) :
c'est la même dérivation que `KNOWN_AGENT_IDS`.

Le `handler` de `observabilitySignalsRoute` devient :

```ts
  handler: async (c) => {
    const result = await serveSignals({
      authorization: c.req.header('authorization'),
      token: process.env.DASHBOARD_TOKEN,
      query: c.req.query(),
      now: new Date(),
      repository: getRepository(),
      deploymentCommit: readDeploymentCommit(),
    });
    return c.json(result.body, result.status, { 'cache-control': 'no-store' });
  },
```

Retirer de `observability.route.ts` les imports devenus inutiles (`buildObservabilitySnapshot`,
`logger`, `authorizeDashboard` si plus utilisé). Ajouter la réponse `400` à `openapi.responses`.

- [ ] **Step 4 : vérifier**

Run : `npm run typecheck && npx vitest run tests/unit/observability tests/unit/quality && npm run lint`
Expected : PASS.

- [ ] **Step 5 : commit**

```bash
git add src/api/observability-serve.ts src/api/observability.route.ts tests/unit/observability/observability-serve.test.ts
git commit -m "feat(observabilité): /observability/signals filtré (fenêtre, agent, maillon, surface), 400 sur valeur inconnue, faits gardés 30 s

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12 : la page à dix onglets

**Files :**
- Modify : `src/api/observability-page.ts`, `src/api/observability-page.script.ts`,
  `src/api/observability-page.styles.ts`
- Create : `src/api/observability-tabs.script.ts`, `src/api/observability-charts.script.ts`
- Test : `tests/unit/observability/observability-route.test.ts` (compléter),
  `tests/unit/observability/observability-page-render.test.ts`

**Interfaces :**
- Consumes : la forme JSON de la tâche 11.
- Produces : `OBSERVABILITY_CHARTS: string` (fonctions `chartSeries`, `chartHistogram`,
  `chartBreakdown`, `chartGauge`, `chartStacked`), `OBSERVABILITY_TABS: string` (constante
  `TABS`, fonctions `card`, `renderTab`, `tabBadges`). Les deux chaînes sont insérées **dans**
  l'IIFE de `OBSERVABILITY_SCRIPT` et partagent `esc`, `STATES`, `UNITS`.

Règles (spec §7) : onglet et filtres dans le fragment (`#tokens?window=24h&agent=…`), jamais
le jeton ; badge par onglet = nombre de signaux en warn ou critical ; sur échec, l'écran
précédent reste affiché sous une bannière « données du HH:MM » ; vue d'ensemble vide d'alertes →
« Rien à signaler sur N exécutions » ; état en toutes lettres et en couleur ;
`insufficient_sample` gris ; un clic ouvre la fiche (`<details>`) ; toute valeur passe par
`esc()`. JavaScript **ES5** (aucune flèche, aucun `let`), comme la page actuelle.

- [ ] **Step 1 : écrire les tests qui échouent**

Compléter `observability-route.test.ts` :

```ts
  it('dix onglets, quatre filtres, et l’état dans le fragment, jamais le jeton', () => {
    for (const label of ['Vue d’ensemble', 'Latence', 'Tokens et quota', 'Qualité', 'Outils', 'Routage',
      'Fiabilité des modèles', 'Sécurité et accès', 'Sans modèle', 'Plateforme et dérive']) {
      expect(OBSERVABILITY_PAGE).toContain(label);
    }
    for (const id of ['f-window', 'f-agent', 'f-link', 'f-surface']) {
      expect(OBSERVABILITY_PAGE).toContain(`id="${id}"`);
    }
    expect(OBSERVABILITY_PAGE).toContain('location.hash');
    expect(OBSERVABILITY_PAGE).not.toMatch(/hash[^;]*token/i);
  });

  it('aucune insertion de valeur sans esc()', () => {
    expect(OBSERVABILITY_PAGE).not.toMatch(/\+ *(?:d|r|s)\.(?:label|question|action|value)\b(?! *===)/);
  });
```

`tests/unit/observability/observability-page-render.test.ts` — exécute le script de rendu sur
un instantané réel, sans navigateur :

```ts
import { describe, it, expect } from 'vitest';
import vm from 'node:vm';

import { OBSERVABILITY_CHARTS } from '../../../src/api/observability-charts.script';
import { OBSERVABILITY_TABS } from '../../../src/api/observability-tabs.script';
import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, NOW, runFact } from '../../helpers/observability-facts';

const PRELUDE = `
  var STATES = { ok: 'ok', warn: 'attention', critical: 'critique', insufficient_sample: 'échantillon insuffisant', no_data_yet: 'rien encore', not_measured: 'non mesuré' };
  var UNITS = { ms: ' ms', percent: ' %', count: '', per_day: ' / jour', hours: ' h', ratio: '', text: '', usd: ' $' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
`;

function render(data: unknown, tab: string): string {
  const sandbox: Record<string, unknown> = { data, tab, out: '' };
  vm.runInNewContext(`${PRELUDE}${OBSERVABILITY_CHARTS}${OBSERVABILITY_TABS}; out = renderTab(data, tab);`, sandbox);
  return String(sandbox.out);
}

const snapshot = (runs = [runFact()]) =>
  JSON.parse(JSON.stringify(buildObservabilitySnapshot(emptyFacts({ runs }), { now: NOW, deploymentCommit: 'abc1234' })));

describe('rendu des onglets', () => {
  it('chaque onglet se rend sans lever', () => {
    for (const tab of ['overview', 'latency', 'tokens', 'quality', 'tools', 'routing', 'reliability', 'security', 'no_model', 'platform']) {
      expect(() => render(snapshot(), tab), tab).not.toThrow();
    }
  });

  it('vue d’ensemble sans alerte : « Rien à signaler sur N exécutions »', () => {
    const html = render(snapshot(), 'overview');
    expect(html).toContain('Rien à signaler sur');
  });

  it('un libellé hostile est échappé', () => {
    const data = snapshot();
    data.signals[0].definition.label = '<img src=x onerror=alert(1)>';
    const html = render(data, data.signals[0].definition.tab);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });

  it('l’état est écrit en toutes lettres', () => {
    expect(render(snapshot(), 'latency')).toMatch(/échantillon insuffisant|rien encore|non mesuré|ok/);
  });
});
```

Si la vue d'ensemble a une alerte dans `snapshot()` (par exemple `residual_risk`, toujours en
`warn`), la règle « seuls les signaux en warn ou critical » l'affiche : adapter le test pour
construire un instantané dont aucune fiche hors vue d'ensemble n'est en alerte, **ou** vérifier
« Rien à signaler » seulement quand `tabBadges` vaut 0 hors `residual_risk`. Ne pas exclure
`residual_risk` du rendu : c'est un risque réel, nommé.

- [ ] **Step 2 : vérifier qu'ils échouent**

Run : `npx vitest run tests/unit/observability/observability-route.test.ts tests/unit/observability/observability-page-render.test.ts`
Expected : FAIL (modules absents, libellés absents).

- [ ] **Step 3 : graphiques**

`src/api/observability-charts.script.ts` :

```ts
export const OBSERVABILITY_CHARTS = String.raw`
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

  function chartSeries(series) {
    if (!series || series.length < 2) { return ''; }
    var vals = series.map(function (p) { return num(p.value); });
    var max = Math.max.apply(null, vals.filter(function (v) { return v !== null; }).concat([1]));
    var pts = vals.map(function (v, i) {
      return v === null ? null : (i * 100 / (series.length - 1)).toFixed(1) + ',' + (30 - v / max * 27).toFixed(1);
    }).filter(Boolean).join(' ');
    return '<svg class="chart series" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label="Série sur 14 jours">'
      + '<polyline points="' + pts + '"/></svg>'
      + '<div class="axis"><span>' + esc(series[0].day.slice(5)) + '</span><span>' + esc(series[series.length - 1].day.slice(5)) + '</span></div>';
  }

  function chartHistogram(h) {
    if (!h) { return ''; }
    var labels = ['≤2 s', '≤5 s', '≤10 s', '≤15 s', '≤25 s', '>25 s'];
    var max = Math.max.apply(null, h.map(function (b) { return b.count; }).concat([1]));
    return '<div class="hist" role="img" aria-label="Histogramme des durées">' + h.map(function (b, i) {
      return '<span title="' + esc(labels[i] || '') + ' : ' + esc(b.count) + '" style="height:' + (b.count / max * 100).toFixed(0) + '%"></span>';
    }).join('') + '</div>';
  }

  function chartBreakdown(b, unit) {
    if (!b) { return ''; }
    var keys = Object.keys(b);
    if (keys.length === 0) { return ''; }
    var nums = keys.map(function (k) { return num(b[k]); });
    var max = Math.max.apply(null, nums.filter(function (v) { return v !== null; }).concat([1]));
    keys.sort(function (x, y) { return (num(b[y]) || 0) - (num(b[x]) || 0); });
    return '<div class="bars">' + keys.map(function (k) {
      var v = num(b[k]);
      var width = v === null ? 0 : (v / max * 100).toFixed(0);
      var shown = b[k] === null ? '—' : esc(b[k]) + (v === null ? '' : (UNITS[unit] || ''));
      return '<div class="bar"><span class="k">' + esc(k) + '</span><span class="track"><i style="width:' + width + '%"></i></span><span class="v">' + shown + '</span></div>';
    }).join('') + '</div>';
  }

  function chartGauge(value, t) {
    var v = num(value);
    if (v === null) { return ''; }
    var w = Math.min(100, Math.max(0, v));
    var marks = t ? [t.warn, t.critical].filter(function (m) { return typeof m === 'number'; }) : [];
    return '<svg class="chart gauge" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="Jauge ' + esc(v) + ' %">'
      + '<rect class="track" x="0" y="2" width="100" height="6"/><rect class="fill" x="0" y="2" width="' + w + '" height="6"/>'
      + marks.map(function (m) { return '<line x1="' + m + '" x2="' + m + '" y1="0" y2="10"/>'; }).join('') + '</svg>';
  }

  function chartStacked(detail) {
    if (!detail) { return ''; }
    var parts = [['queueMs', 'attente'], ['modelMs', 'modèle'], ['postMs', 'publication']];
    var total = parts.reduce(function (a, p) { return a + (num(detail[p[0]]) || 0); }, 0);
    if (total === 0) { return ''; }
    return '<div class="stack" role="img" aria-label="Décomposition de la durée">' + parts.map(function (p, i) {
      var v = num(detail[p[0]]) || 0;
      return '<i class="s' + i + '" style="width:' + (v / total * 100).toFixed(1) + '%" title="' + esc(p[1]) + ' ' + esc(v) + ' ms"></i>';
    }).join('') + '</div><div class="legend">attente · modèle · publication</div>';
  }
`;
```

- [ ] **Step 4 : onglets et cartes**

`src/api/observability-tabs.script.ts` :

```ts
export const OBSERVABILITY_TABS = String.raw`
  var TABS = [['overview', 'Vue d’ensemble'], ['latency', 'Latence'], ['tokens', 'Tokens et quota'],
    ['quality', 'Qualité'], ['tools', 'Outils'], ['routing', 'Routage'], ['reliability', 'Fiabilité des modèles'],
    ['security', 'Sécurité et accès'], ['no_model', 'Sans modèle'], ['platform', 'Plateforme et dérive']];
  var ALERT = { warn: true, critical: true };
  var DIM_LABELS = { agent: 'agent', link: 'maillon', surface: 'surface' };

  function chartFor(s) {
    var d = s.definition, r = s.reading;
    if (d.id === 'latency_breakdown') { return chartStacked(r.detail); }
    if (d.id === 'tokens_per_day_vs_quota') { return chartGauge(r.value, d.thresholds); }
    if (r.histogram) { return chartHistogram(r.histogram); }
    if (r.breakdown) { return chartBreakdown(r.breakdown, d.unit); }
    return chartSeries(r.series);
  }

  function card(s) {
    var d = s.definition, r = s.reading;
    var value = r.value === null ? '—' : esc(r.value) + (UNITS[d.unit] || '');
    var detail = r.detail ? Object.keys(r.detail).map(function (k) {
      return esc(k) + ' ' + esc(r.detail[k] === null ? '—' : r.detail[k]);
    }).join(' · ') : '';
    var t = d.thresholds;
    var src = d.source.from ? d.source.from.join(' · ') : d.source.notMeasured;
    var unfiltered = r.unfiltered && r.unfiltered.length
      ? '<div class="unfiltered">non filtré par ' + r.unfiltered.map(function (x) { return esc(DIM_LABELS[x] || x); }).join(', ') + '</div>' : '';
    return '<div class="card ' + esc(r.state) + '">'
      + '<div class="label">' + esc(d.label) + '</div>'
      + '<div class="state-word">' + esc(STATES[r.state] || r.state) + '</div>'
      + '<div class="value">' + value + '</div>'
      + '<div class="n">n = ' + esc(r.n) + ' · fenêtre ' + esc(d.window) + '</div>'
      + unfiltered
      + (detail ? '<div class="detail">' + detail + '</div>' : '')
      + chartFor(s)
      + '<details><summary>Fiche</summary>'
      + '<p><b>Question</b> : ' + esc(d.question) + '</p>'
      + (t ? '<p><b>Seuils</b> : attention ' + esc(t.warn) + (t.critical !== undefined ? ', critique ' + esc(t.critical) : '') + ' — ' + esc(t.justification) + '</p>' : '<p><b>Seuils</b> : aucun, signal de contexte.</p>')
      + '<p><b>Si rouge</b> : ' + esc(d.action) + '</p>'
      + '<p><b>Propriétaire</b> : ' + esc(d.owner) + ' · <b>Source</b> : ' + esc(src) + '</p>'
      + '</details></div>';
  }

  function tabBadges(data) {
    var counts = {};
    data.signals.forEach(function (s) {
      if (ALERT[s.reading.state]) { counts[s.definition.tab] = (counts[s.definition.tab] || 0) + 1; }
    });
    return counts;
  }

  function renderTab(data, tab) {
    var mine = data.signals.filter(function (s) { return s.definition.tab === tab; });
    if (tab !== 'overview') {
      return '<div class="grid">' + mine.map(card).join('') + '</div>';
    }
    var alerts = data.signals.filter(function (s) { return s.definition.tab !== 'overview' && ALERT[s.reading.state]; });
    var calm = '<p class="calm">Rien à signaler sur ' + esc(data.traced) + ' exécutions.</p>';
    return '<div class="grid slo">' + mine.map(card).join('') + '</div>'
      + '<h2>En alerte</h2>'
      + (alerts.length ? '<div class="grid">' + alerts.map(card).join('') + '</div>' : calm);
  }
`;
```

- [ ] **Step 5 : script principal, coquille et styles**

`src/api/observability-page.script.ts` :

```ts
import { OBSERVABILITY_CHARTS } from './observability-charts.script';
import { OBSERVABILITY_TABS } from './observability-tabs.script';

export const OBSERVABILITY_SCRIPT = String.raw`(function () {
  var STATES = { ok: 'ok', warn: 'attention', critical: 'critique', insufficient_sample: 'échantillon insuffisant', no_data_yet: 'rien encore', not_measured: 'non mesuré' };
  var UNITS = { ms: ' ms', percent: ' %', count: '', per_day: ' / jour', hours: ' h', ratio: '', text: '', usd: ' $' };
  var LINK_LABELS = { google: 'gemini' };
  var KEY = 'marcel-observability-token';
  var $ = function (id) { return document.getElementById(id); };
  var last = null;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
${OBSERVABILITY_CHARTS}
${OBSERVABILITY_TABS}
  function readHash() {
    var raw = location.hash.replace(/^#/, '');
    var parts = raw.split('?');
    var tab = TABS.some(function (t) { return t[0] === parts[0]; }) ? parts[0] : 'overview';
    var filters = { window: '7d', agent: 'all', link: 'all', surface: 'all' };
    (parts[1] || '').split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (kv[0] in filters && kv[1]) { filters[kv[0]] = decodeURIComponent(kv[1]); }
    });
    return { tab: tab, filters: filters };
  }

  function writeHash(tab, filters) {
    var q = Object.keys(filters).filter(function (k) { return filters[k] !== 'all' && !(k === 'window' && filters[k] === '7d'); })
      .map(function (k) { return k + '=' + encodeURIComponent(filters[k]); }).join('&');
    location.hash = tab + (q ? '?' + q : '');
  }

  function fillSelect(id, values, current, label) {
    var sel = $(id);
    var opts = ['all'].concat(values);
    if (opts.indexOf(current) === -1) { opts.push(current); }
    sel.innerHTML = opts.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v === 'all' ? 'tous' : (label[v] || v)) + '</option>';
    }).join('');
  }

  function render(data) {
    var h = readHash();
    var badges = tabBadges(data);
    $('tabs').innerHTML = TABS.map(function (t) {
      var n = badges[t[0]] || 0;
      return '<a href="#" data-tab="' + esc(t[0]) + '" class="' + (t[0] === h.tab ? 'on' : '') + '">' + esc(t[1])
        + (n ? ' <span class="badge" aria-label="' + esc(n) + ' en alerte">' + esc(n) + '</span>' : '') + '</a>';
    }).join('');
    fillSelect('f-agent', data.available.agents, h.filters.agent, {});
    fillSelect('f-link', data.available.links.map(function (l) { return LINK_LABELS[l] || l; }), h.filters.link, {});
    $('main').innerHTML = renderTab(data, h.tab);
    $('foot').textContent = data.traced + ' exécutions lues sur 14 jours'
      + (data.facts.truncated ? ' (tronqué : seules les plus récentes)' : '')
      + (data.facts.notMeasured ? ', dont ' + data.facts.notMeasured + ' antérieures à l’étape 2' : '')
      + (data.unreadableDetails ? ', ' + data.unreadableDetails + ' traces illisibles' : '')
      + (data.unreadableTables.length ? ' · tables illisibles : ' + data.unreadableTables.join(', ') : '')
      + '. Une trace peut manquer : l’audit ne bloque jamais une réponse.';
    $('state').textContent = 'à jour ' + new Date(data.at).toLocaleTimeString('fr-FR');
    $('stale').textContent = '';
  }

  function stale(reason) {
    $('state').textContent = reason;
    if (last) { $('stale').textContent = 'Données du ' + new Date(last.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' — la lecture a échoué.'; }
  }

  function load() {
    var token = '';
    try { token = sessionStorage.getItem(KEY) || ''; } catch (e) {}
    if (!token) { $('state').textContent = 'jeton requis'; return; }
    var f = readHash().filters;
    var q = Object.keys(f).map(function (k) { return k + '=' + encodeURIComponent(f[k]); }).join('&');
    fetch('/observability/signals?' + q, { headers: { 'Authorization': 'Bearer ' + token } })
      .then(function (res) { return res.json().then(function (body) { return { status: res.status, body: body }; }); })
      .then(function (x) {
        if (!x.body.ok) { stale('refusé (' + x.status + (x.body.filter ? ', filtre ' + x.body.filter : '') + ')'); return; }
        last = x.body;
        render(last);
      })
      .catch(function () { stale('lecture impossible'); });
  }

  $('tabs').addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-tab]') : null;
    if (!a) { return; }
    e.preventDefault();
    writeHash(a.getAttribute('data-tab'), readHash().filters);
  });
  ['f-window', 'f-agent', 'f-link', 'f-surface'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      var h = readHash();
      h.filters[id.slice(2)] = $(id).value;
      writeHash(h.tab, h.filters);
    });
  });
  window.addEventListener('hashchange', function () {
    var f = readHash().filters;
    $('f-window').value = f.window;
    $('f-surface').value = f.surface;
    if (last && last.filters && JSON.stringify(last.filters) === JSON.stringify(f)) { render(last); } else { load(); }
  });
  $('go').addEventListener('click', function () {
    try { sessionStorage.setItem(KEY, $('token').value.trim()); } catch (e) {}
    load();
  });
  load();
  setInterval(load, 60000);
})();
`;
```

Le filtre `link` affiche `gemini` pour le fait `google` ; la route attend `gemini` : la valeur
de l'option est donc déjà la bonne.

Dans `observability-page.ts`, remplacer le contenu de `<header>` et `<main>` :

```html
  <header>
    <h1>Marcel fonctionne-t-il ?</h1>
    <p class="lede">Chaque signal pose une question, porte un seuil justifié et dit quoi faire s'il
    rougit. Un signal gris n'a pas assez d'observations pour conclure : ce n'est pas un vert.</p>
    <div class="bar">
      <input id="token" type="password" placeholder="Jeton du tableau de bord" autocomplete="off" />
      <button id="go">Ouvrir</button>
      <span class="state" id="state">—</span>
    </div>
    <div class="filters">
      <label>Fenêtre <select id="f-window"><option value="24h">24 h</option><option value="7d" selected>7 jours</option><option value="14d">14 jours</option></select></label>
      <label>Agent <select id="f-agent"><option value="all">tous</option></select></label>
      <label>Maillon <select id="f-link"><option value="all">tous</option></select></label>
      <label>Surface <select id="f-surface"><option value="all">toutes</option><option value="dm">DM</option><option value="channel">canal</option></select></label>
    </div>
    <nav id="tabs" class="tabs" aria-label="Plans"></nav>
    <div id="stale" class="stale" role="status"></div>
  </header>
  <main id="main"></main>
```

et ajouter dans `<nav id="tabs">` le rendu initial statique des dix libellés (pour qu'ils
existent avant le premier chargement et pour le test) :

```html
    <nav id="tabs" class="tabs" aria-label="Plans"><a>Vue d’ensemble</a><a>Latence</a><a>Tokens et quota</a><a>Qualité</a><a>Outils</a><a>Routage</a><a>Fiabilité des modèles</a><a>Sécurité et accès</a><a>Sans modèle</a><a>Plateforme et dérive</a></nav>
```

Le test « la coquille ne porte aucun chiffre » (`/\b\d+\s?ms\b/`) reste vert : les libellés
d'histogramme (`≤2 s`) sont en secondes et vivent dans le script.

Ajouter à `observability-page.styles.ts` (garder l'existant, retirer `.band`) :

```css
  :root[data-theme="dark"] {
    --ink: #e8e6e1; --paper: #0e1214; --slate: #8f9b98; --rule: rgba(232,230,225,.16);
    --ok: #4fbfa2; --warn: #e0b04c; --crit: #e0765c; --grey: #6f7776;
  }
  .filters { display: flex; gap: .8rem; flex-wrap: wrap; margin: .4rem 0 1rem; font-size: .9rem; }
  select { font: inherit; padding: .3rem .5rem; border: 1px solid var(--rule); background: transparent; color: var(--ink); border-radius: 4px; }
  .tabs { display: flex; gap: .2rem; overflow-x: auto; border-bottom: 1px solid var(--rule); scrollbar-width: thin; }
  .tabs a { padding: .5rem .7rem; white-space: nowrap; color: var(--slate); text-decoration: none; border-bottom: 2px solid transparent; cursor: pointer; }
  .tabs a.on { color: var(--ink); border-bottom-color: var(--ink); }
  .badge { display: inline-block; min-width: 1.2em; padding: 0 .3em; border-radius: 9px; background: var(--crit); color: var(--paper); font-size: .75rem; text-align: center; }
  .stale { color: var(--warn); font-size: .9rem; margin-top: .5rem; }
  .state-word { font-size: .8rem; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; color: var(--grey); }
  .card.ok .state-word { color: var(--ok); } .card.warn .state-word { color: var(--warn); } .card.critical .state-word { color: var(--crit); }
  .unfiltered { font-size: .75rem; color: var(--warn); }
  .calm { color: var(--slate); padding: 1rem 0; }
  .chart { width: 100%; display: block; margin-top: .4rem; }
  .series { height: 32px; } .series polyline { fill: none; stroke: var(--slate); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .axis { display: flex; justify-content: space-between; font-family: var(--mono); font-size: .7rem; color: var(--slate); }
  .gauge { height: 12px; } .gauge .track { fill: var(--rule); } .gauge .fill { fill: var(--slate); } .gauge line { stroke: var(--crit); stroke-width: .6; }
  .bars { margin-top: .4rem; display: grid; gap: 3px; }
  .bar { display: grid; grid-template-columns: minmax(0, 9em) 1fr auto; gap: .4rem; align-items: center; font-family: var(--mono); font-size: .72rem; }
  .bar .k { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--slate); }
  .bar .track { height: 6px; background: var(--rule); border-radius: 3px; overflow: hidden; }
  .bar .track i { display: block; height: 100%; background: var(--slate); }
  .stack { display: flex; height: 10px; margin-top: .5rem; border-radius: 3px; overflow: hidden; }
  .stack i { display: block; height: 100%; } .stack .s0 { background: var(--grey); } .stack .s1 { background: var(--slate); } .stack .s2 { background: var(--ink); opacity: .5; }
  .legend { font-size: .7rem; color: var(--slate); }
  .grid.slo { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
  @media (max-width: 480px) { .grid { grid-template-columns: 1fr; } }
```

- [ ] **Step 6 : vérifier**

Run : `npx vitest run tests/unit/observability && npm run typecheck && npm run lint`
Expected : PASS.

Puis rendu réel : `npm run dev`, ouvrir `http://localhost:4111/observability`, poser
`DASHBOARD_TOKEN` (lu dans `.env`, **jamais affiché**), vérifier à la main : les dix onglets,
les badges, un filtre qui change l'URL et recharge, un filtre invalide tapé dans l'URL
(`#overview?agent=xxx`) qui laisse l'écran précédent sous la bannière, le mode sombre, la
largeur téléphone (390 px) sans défilement horizontal. Noter ce qui a été vu dans le message de
commit.

- [ ] **Step 7 : commit**

```bash
git add src/api/observability-page.ts src/api/observability-page.script.ts src/api/observability-page.styles.ts src/api/observability-tabs.script.ts src/api/observability-charts.script.ts tests/unit/observability
git commit -m "feat(observabilité): page à dix onglets, filtres dans l'URL, graphiques SVG faits main, écran gardé sur échec

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13 : documentation, vérification complète, déploiement, sonde

**Files :**
- Modify : `docs/conception/observability.md`, `CHANGELOG.md`, `CLAUDE.md` (bannière)
- Modify (si besoin) : `docs/conception/notification.md` (entrées sur `explainRoute`,
  `auditShortCircuit`, `callAgentModel`)

- [ ] **Step 1 : documentation ancrée sur les déclarations**

Ajouter à `docs/conception/observability.md` une entrée par décision, chacune **avant la
déclaration exacte** qu'elle commente (recopier la ligne de déclaration telle qu'elle est dans
le code : les tests `design-docs-anchor-real-code` et `design-docs-anchor-right-file` le
vérifient) :

- `src/shared/observability/turn-recorder.ts`, avant
  `export async function runInTurn<T>(` : pourquoi un `AsyncLocalStorage` plutôt qu'un
  paramètre traversant Mastra ; inerte hors tour ; l'instantané d'un tour en échec est posé sur
  l'erreur (`WeakMap`).
- `src/shared/observability/link-failure.ts`, avant `export function classifyLinkFailure(` : le
  message est lu pour classer, jamais stocké (il peut citer le prompt).
- `src/shared/observability/tool-timing.ts`, avant `export function withToolTiming<` :
  enveloppe maison, noms d'OTel GenAI, pas `@mastra/observability` (zod) ; `denied` reconnu sur
  les trois formes de refus.
- `src/shared/observability/ungrounded-entities.ts`, avant
  `export function countUngroundedEntities(` : pas de noms en v1 ; une date française est
  ancrée par sa forme ISO ; c'est un signal de tri.
- `src/features/observability/domain/services/fact-filters.ts`, avant
  `export function filterFacts(` : filtre côté serveur, le jugement n'est écrit qu'une fois ;
  `gemini` côté page, `google` côté trace.
- `src/features/observability/domain/services/run-derivations.ts`, avant
  `export function misroutes(` (tour quitté marqué) et avant `export const PRICES_USD_PER_MTOK`
  (équivalents datés, URL des pages relevées).
- `src/features/observability/domain/services/readings-drift.ts`, avant
  `export const driftReadings` : persistance = les deux moitiés de la semaine courante.
- `src/features/observability/domain/services/readings-reliability.ts`, avant
  `const PRIVACY_FLOOR = 3;` : « moins de 3 » sur la détresse, à 7 personnes.
- `src/api/observability-serve.ts`, avant `export const FACTS_TTL_MS = 30_000;` : un seul jeu
  de faits sur 14 jours, 30 s par instance, 400 sans repli silencieux.

Mettre à jour l'en-tête « Périmètre » de la page (ajouter `SHORT_CIRCUIT` et
`src/shared/observability/`). Dans `docs/conception/notification.md`, ajouter une entrée avant
`export function explainRoute(` (le collant ne revendique un outil que s'il le porte) et avant
`export function auditShortCircuit(` (écrite au moment du choix, avant d'agir ; `durationMs`
nul pour `profile_done`, qui ne connaît pas l'horodatage du message).

`CHANGELOG.md` : une entrée datée 2026-11-09 qui reprend la liste des écritures, le nombre de
signaux, les filtres, et les trois réserves de la spec §12.

`CLAUDE.md` : une ligne dans la bannière d'état, sous l'entrée du 2026-11-06 (soir), avec les
comptes **remesurés** à l'étape 2 ci-dessous et le déploiement de l'étape 4.

- [ ] **Step 2 : vérification complète**

Utiliser le skill `kisso-verify`. À défaut, run, dans cet ordre :

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run build
```

Expected : 0 erreur de typage, 0 erreur et 0 warning de lint, tous les tests verts, build vert
(`verify:bundle` importe réellement `index.mjs`). Coller les sorties réelles dans le compte rendu.

- [ ] **Step 3 : commit de la documentation**

```bash
git add docs/conception CHANGELOG.md CLAUDE.md
git commit -m "docs(observabilité): étape 2 — pourquoi le contexte de tour, l'enveloppe d'outil, les filtres serveur et les équivalents datés

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 4 : déployer et sonder (aucun DDL)**

```bash
npx vercel --prod --yes
```

Puis, avec `DASHBOARD_TOKEN` lu depuis `.env` sans jamais l'afficher :

```bash
BASE=https://<domaine de production>
curl -s -o /dev/null -w '%{http_code}\n' $BASE/observability                                   # 200
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/observability/signals?agent=xxx" -H "Authorization: Bearer $DASHBOARD_TOKEN"   # 400
curl -s "$BASE/observability/signals" -H "Authorization: Bearer $DASHBOARD_TOKEN" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);console.log(j.ok,j.signals.length,j.facts)})"   # true ~60 {...}
```

Puis un appel réel (il consomme du quota, **un seul**) :
`npx tsx --env-file=.env scripts/probe-message.mts` avec une phrase qui appelle un outil
(« qui s'occupe du backend ? »), et un « bonjour ». Relire la dernière ligne `AGENT_RUN` et la
dernière `SHORT_CIRCUIT` (requête SQL en lecture seule sur la Turso de production) : la première
doit porter `route`, `threadKey`, `toolSpans` non vide, `cachedInputTokens` et `failedLinks` ; la
seconde `resourceId = 'bare_greeting'`. Relever au passage la valeur de `cachedInputTokens` et les
en-têtes `x-ratelimit-*` de Groq si la sonde les journalise : ils tranchent les deux premières
réserves de la spec §12, à reporter dans `CHANGELOG.md` (commit de suivi).

Si `scripts/probe-message.mts` n'existe pas sous ce nom, chercher la sonde qui poste un message
signé (`ls scripts | grep -i probe`) ; ne pas en écrire une nouvelle sans le demander.

- [ ] **Step 5 : compte rendu**

Rendre à l'utilisateur : commits, sorties de vérification, identifiant du déploiement, résultat
des trois `curl` et de la sonde, et ce qui reste ouvert (seuils provisoires à recalibrer dans
deux semaines, constantes datées).

---

## Auto-relecture (faite à l'écriture)

- **Couverture de la spec** : §3.1 → T2 ; §3.2 `route` T1+T5, `threadKey` T2+T5, `failedLinks`
  T2+T5, `cachedInputTokens` T5, `toolSpans` T3+T5, `ungrounded` T4+T5 ; §3.3 → T6 ; §3.4 →
  contraintes globales + tests T2, T3, T5, T10 ; §4 → T8 (+ `not_measured` par `stage2Reading`,
  T9) ; §5 → T9 et T10 ; §6 → T7 (`parseFilters`, `filterFacts`) et T11 ; §7 → T12 ; §8 → T10
  (clés), T10 (« moins de 3 »), `threadKey` jamais rendu ; §9 → T6 (trace perdue), T7
  (`unreadableDetails`), T11 (503) ; §10 → réparti ; §11 → T13.
- **Écarts assumés et signalés** : `surface` et `accessLevel` ajoutés à `AGENT_RUN` (T5) pour
  servir le filtre et la répartition demandés ; `snapshotTurn` remplacé par `runInTurn` +
  `turnOfError` (T2) ; la persistance de la dérive lue sur les deux moitiés de semaine (T10) ;
  `link=gemini` traduit en `google` (T7).
- **Cohérence des noms** : `RouteExplanation`, `TurnSnapshot`, `ObservedTurn`, `RunFact.stage2`,
  `ReadingContext`, `Readings`, `stage2Reading`, `FactFilters`, `WINDOW_DAYS`,
  `serveSignals`/`resetFactsCache` sont définis une fois et repris tels quels.
