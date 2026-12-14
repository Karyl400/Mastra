export type RunStatus = 'completed' | 'suspended' | 'cut';

export interface ToolCallRecord {
  readonly name: string;
  readonly input: unknown;
}

export interface RunUsage {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly cachedInputTokens: number | null;
}

export interface AgentRun {
  readonly runId: string;
  readonly status: RunStatus;
  readonly text: string;
  readonly finishReason: string | null;
  readonly toolCalls: readonly ToolCallRecord[] | null;
  readonly toolResultsText: string | null;
  readonly traceEvidence: string | null;
  readonly usage: RunUsage | null;
  readonly steps: number | null;
  readonly servedBy: string | null;
  readonly suspension: { readonly tool: string; readonly input: unknown } | null;
}
