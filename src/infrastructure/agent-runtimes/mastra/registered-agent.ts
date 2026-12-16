import type { AgentRunner, AgentSpec, RunBounds } from '../../../shared/agent-runtime';
import { MastraRunner, type MastraGenerator } from './mastra-runner';

export function runnerForRegisteredAgent(agent: unknown): AgentRunner {
  return new MastraRunner({ buildAgent: () => agent as MastraGenerator });
}

export function registeredAgentSpec(id: string, bounds: RunBounds): AgentSpec {
  return { id, instructions: '', tools: [], bounds };
}
