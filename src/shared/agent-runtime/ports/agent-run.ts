export type RunStatus = 'completed' | 'suspended' | 'cut';

export interface ToolCallRecord {
  readonly name: string;
  readonly input: unknown;
}

export interface AgentRun {
  readonly runId: string;
  readonly status: RunStatus;
  readonly text: string;
  readonly toolCalls: readonly ToolCallRecord[] | null;
  readonly usage: { readonly inputTokens: number; readonly outputTokens: number } | null;
  readonly steps: number | null;
  readonly suspension: { readonly tool: string; readonly input: unknown } | null;
}
