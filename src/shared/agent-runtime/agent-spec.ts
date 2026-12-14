import type { ToolSpec } from './tool-spec';

export interface RunBounds {
  readonly maxSteps: number;
  readonly deadlineMs: number;
}

export const DEFAULT_BOUNDS: RunBounds = { maxSteps: 8, deadlineMs: 60_000 };

export const MAX_TOOLS_PER_AGENT = 15;

export interface AgentSpec {
  readonly id: string;
  readonly instructions: string;
  readonly tools: readonly ToolSpec[];
  readonly bounds: RunBounds;
}
