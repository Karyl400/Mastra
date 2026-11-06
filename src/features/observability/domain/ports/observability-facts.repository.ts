export const OBSERVABILITY_WINDOW_DAYS = 14;
export type ServedLinkFact = 'groq' | 'google' | 'mistral' | 'unknown' | null;
export interface RunFact {
  readonly at: number;
  readonly status: string;
  readonly durationMs: number | null;
  readonly queueMs: number | null;
  readonly firstSignalMs: number | null;
  readonly modelMs: number | null;
  readonly postMs: number | null;
  readonly servedLink: ServedLinkFact;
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
  readonly rateLimitedAt: readonly number[];
  readonly dedup: readonly DedupFact[];
  readonly health: readonly HealthFact[];
  readonly dispatch: readonly DispatchFact[];
  readonly strandedReminders: number | null;
  readonly lastSlackEventAt: number | null;
  readonly unreadableTables: readonly string[];
  readonly unreadableDetails: number;
}
export interface ObservabilityFactsRepository {
  readFacts(now: Date): Promise<ObservabilityFacts>;
}
