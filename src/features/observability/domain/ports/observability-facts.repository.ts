export const OBSERVABILITY_WINDOW_DAYS = 14;
export type ServedLinkFact = 'groq' | 'google' | 'mistral' | 'unknown' | null;
export type Surface = 'dm' | 'channel';
export interface FailedLinkFact {
  readonly link: string;
  readonly status: number | null;
  readonly kind: 'quota' | 'schema' | 'timeout' | 'other';
}
export interface ToolSpanFact {
  readonly tool: string;
  readonly durationMs: number;
  readonly outcome: 'ok' | 'threw' | 'denied';
}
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
export interface ShortCircuitFact {
  readonly at: number;
  readonly kind: string;
  readonly surface: Surface | null;
  readonly durationMs: number | null;
}
export interface RateLimitedFact {
  readonly at: number;
  readonly rule: string | null;
}
export interface AuthzDeniedFact {
  readonly at: number;
  readonly surface: Surface | null;
}
export type DedupOutcome =
  'duplicate_local' | 'duplicate_shared' | 'reclaimed_local' | 'reclaimed_shared';
export interface DedupFact {
  readonly at: number;
  readonly outcome: DedupOutcome;
  readonly retryNum: number | null;
}
export interface HealthFact {
  readonly at: number;
  readonly links: readonly { id: string; ok: boolean; ms: number; error?: string }[];
}
export interface DispatchFact {
  readonly at: number;
  readonly due: number;
  readonly sent: number;
  readonly failed: number;
  readonly skipped: number;
  readonly stale: number;
}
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
export interface ObservabilityFactsRepository {
  readFacts(now: Date): Promise<ObservabilityFacts>;
}
