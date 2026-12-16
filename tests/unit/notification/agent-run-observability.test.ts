import { describe, it, expect } from 'vitest';

import {
  describeAgentRun,
  type ObservedTurn,
} from '../../../src/features/notification/infrastructure/handlers/agent-run-audit';
import {
  readCachedInputTokens,
  readToolResultsText,
} from '../../../src/features/notification/infrastructure/handlers/agent-run-logs';
import { makeSlackHandler, makeGeneratingMastra } from '../../helpers/slack-handler';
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

  it('la décision de routage est écrite avec sa source et ses scores', () => {
    const decision = {
      agentId: 'knowledgeAgent',
      source: 'sticky_margin' as const,
      topAgent: 'recruitmentAgent',
      topScore: 0.71,
      stickyScore: 0.65,
    };
    const observed = {
      route: null,
      decision,
      threadKey: 't',
      turn: null,
      cachedInputTokens: null,
      ungrounded: { checked: 0, missing: 0 },
      surface: 'dm',
      accessLevel: null,
    } as ObservedTurn;
    expect(describeAgentRun({ ...base, observed }).details.routing).toEqual(decision);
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
      state: {
        startedAt: 1_000_200,
        modelStartedAt: 1_001_000,
        modelEndedAt: 1_003_000,
        postStartedAt: 1_003_100,
      },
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

describe('describeAgentRun — étape 2', () => {
  it('écrit les faits observés, sans aucun texte', () => {
    const { details } = describeAgentRun({ ...base, observed: OBSERVED });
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

  it('sans observation, aucune clé de l’étape 2 n’apparaît', () => {
    const { details } = describeAgentRun(base);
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

it('un tour réel écrit route, threadKey, surface et ungrounded dans AGENT_RUN', async () => {
  const entries: { action: string; details?: Record<string, unknown> }[] = [];
  const { mastra } = makeGeneratingMastra('Voilà.');
  const harness = makeSlackHandler({
    mastra,
    auditSink: async (entry: { action: string; details?: Record<string, unknown> }) => {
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
