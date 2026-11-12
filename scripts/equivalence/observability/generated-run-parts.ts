import type {
  FailedLinkFact,
  ToolSpanFact,
} from '../../../src/features/observability/domain/ports/observability-facts.repository';
import { between, maybe, pickFrom, type Random } from '../seeded-random';

export const TOOLS = [
  'findExpertise',
  'searchKnowledge',
  'sendNotification',
  'generateDocument',
  'listChannels',
  'getEmployeeProfile',
];

export function measures(r: Random) {
  return {
    durationMs: maybe(r, 0.9, () => between(r, 300, 40000)),
    queueMs: maybe(r, 0.8, () => between(r, 0, 3000)),
    firstSignalMs: maybe(r, 0.8, () => between(r, 100, 5000)),
    modelMs: maybe(r, 0.8, () => between(r, 200, 30000)),
    postMs: maybe(r, 0.8, () => between(r, 50, 2000)),
    steps: maybe(r, 0.85, () => between(r, 1, 7)),
    inputTokens: maybe(r, 0.85, () => between(r, 500, 14000)),
    outputTokens: maybe(r, 0.85, () => between(r, 20, 900)),
  };
}

export function verdicts(r: Random, calls: readonly string[] | null) {
  return {
    toolCalls: calls,
    actedOn: maybe(r, 0.5, () => (calls ?? []).filter(() => r() < 0.5)),
    unsupportedClaim: r() < 0.08,
    deliveryPromise: r() < 0.06,
    truncated: r() < 0.05,
    redacted: pickFrom(r, [0, 0, 0, 1, 2]),
    blocked: r() < 0.04,
  };
}

function failedLinks(r: Random): FailedLinkFact[] {
  return Array.from({ length: between(r, 0, 2) }, () => ({
    link: pickFrom(r, ['groq', 'google', 'mistral']),
    status: pickFrom(r, [429, 400, 500, 503, null]),
    kind: pickFrom(r, ['quota', 'schema', 'timeout', 'other'] as const),
  }));
}

function toolSpans(r: Random, calls: readonly string[] | null): ToolSpanFact[] {
  return (calls ?? []).map((tool) => ({
    tool,
    durationMs: between(r, 5, 4000),
    outcome: pickFrom(r, ['ok', 'ok', 'ok', 'threw', 'denied'] as const),
  }));
}

export function stage2Fields(r: Random, calls: readonly string[] | null) {
  return {
    routeTier: pickFrom(r, ['escape', 'sticky', 'topic', 'default', null]),
    requiredTool: maybe(r, 0.4, () => pickFrom(r, TOOLS)),
    threadKey: maybe(r, 0.9, () => `k${between(r, 1, 25)}`),
    cachedInputTokens: maybe(r, 0.7, () => between(r, 0, 6000)),
    failedLinks: maybe(r, 0.8, () => failedLinks(r)),
    toolSpans: maybe(r, 0.8, () => toolSpans(r, calls)),
    ungrounded: maybe(r, 0.6, () => ({ checked: between(r, 0, 6), missing: between(r, 0, 2) })),
  };
}
