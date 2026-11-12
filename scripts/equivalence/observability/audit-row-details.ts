import { pickFrom, type Random } from '../seeded-random';

type Template = Readonly<Record<string, readonly unknown[]>>;

const NUMBERS = [1200, 4000, 9000, 0, -5, 'x', null, 3.5];
const TOOLS = [['findExpertise', 'searchKnowledge'], ['sendNotification', 7], 'x', null];
const MALFORMED = ['{tronqué', 'null', '42', '"texte"', '[]'];

const RUN: Template = {
  durationMs: NUMBERS,
  queueMs: NUMBERS,
  firstSignalMs: NUMBERS,
  modelMs: NUMBERS,
  postMs: NUMBERS,
  servedLink: ['groq', 'google', 'mistral', 'unknown', 'other', 3],
  steps: NUMBERS,
  inputTokens: NUMBERS,
  outputTokens: NUMBERS,
  toolCalls: TOOLS,
  actedOn: TOOLS,
  unsupportedClaim: ['phrase', true, null],
  deliveryPromise: ['phrase', false],
  truncated: [true, 'true', false],
  redacted: NUMBERS,
  blocked: [true, false],
  threadKey: ['k1', 'k2', null, 4],
  surface: ['dm', 'channel', 'x'],
  accessLevel: ['full', 'readonly', null],
  route: [{ tier: 'topic', requiredTool: 'findExpertise' }, { tier: 'nope', requiredTool: 3 }, 'x'],
  cachedInputTokens: NUMBERS,
  failedLinks: [[{ link: 'groq', status: 429, kind: 'quota' }], [{ link: 5, kind: 'zz' }], 'x'],
  toolSpans: [[{ tool: 'findExpertise', durationMs: 40, outcome: 'ok' }], [{ tool: 9 }], null],
  ungrounded: [{ checked: 3, missing: 1 }, { checked: 'x' }, 'x', null],
};

const TEMPLATES: Readonly<Record<string, Template>> = {
  AGENT_RUN: RUN,
  RATE_LIMITED: { rule: ['daily', 'burst', 4, null] },
  SLACK_DEDUP: { outcome: ['duplicate_local', 'reclaimed_shared', 'x'], retryNum: NUMBERS },
  MODEL_HEALTH: {
    links: [
      [{ id: 'groq', ok: true, ms: 300 }],
      [{ id: 'mistral', ok: false, ms: 900, error: '429' }],
      'x',
    ],
  },
  REMINDERS_DISPATCH: {
    due: NUMBERS,
    sent: NUMBERS,
    failed: NUMBERS,
    skipped: NUMBERS,
    stale: NUMBERS,
  },
  SHORT_CIRCUIT: {
    kind: ['bare_greeting', 'distress', 'forget', 3],
    isDirectMessage: [true, false, 'x'],
    durationMs: NUMBERS,
  },
  AUTHZ_DENIED: { isDirectMessage: [true, false, null] },
  SLACK_MESSAGE: {},
};

export const AUDIT_ACTIONS = Object.keys(TEMPLATES);

export function auditDetails(r: Random, action: string): string | null {
  const roll = r();
  if (roll < 0.06) {
    return pickFrom(r, MALFORMED);
  }
  if (roll < 0.12) {
    return null;
  }
  const template = TEMPLATES[action] ?? {};
  const entries = Object.entries(template).map(([key, choices]) => [key, pickFrom(r, choices)]);
  return JSON.stringify(Object.fromEntries(entries));
}
