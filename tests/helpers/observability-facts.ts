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
