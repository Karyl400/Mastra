import type { AgentRun } from './agent-run';
import type { AgentSpec, RunBounds } from './agent-spec';
import type { RequestScope } from './request-scope';

export interface ChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface RunOptions {
  readonly request?: RequestScope;
  readonly bounds?: Partial<RunBounds>;
}

export type ApprovalDecision = 'approve' | 'deny';

export interface RunnerCapabilities {
  readonly resume: boolean;
  readonly classify: boolean;
}

export interface AgentRunner {
  readonly capabilities: RunnerCapabilities;
  run(agent: AgentSpec, messages: readonly ChatMessage[], options: RunOptions): Promise<AgentRun>;
  resume(runId: string, decision: ApprovalDecision): Promise<AgentRun>;
}

export interface AgentCatalog {
  get(agentId: string): AgentSpec | undefined;
}
