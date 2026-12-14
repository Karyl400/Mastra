import type {
  AgentRun,
  AgentSpec,
  RequestScope,
  RunStatus,
  ToolSpec,
} from '../../../shared/agent-runtime';
import type { ToolCallRecord } from '../../../shared/agent-runtime';
import type { Scenario } from './scenario';

export interface RunState {
  readonly runId: string;
  readonly agent: AgentSpec;
  readonly request: RequestScope | undefined;
  readonly scenario: Scenario;
  readonly maxSteps: number;
  readonly calls: ToolCallRecord[];
  index: number;
  text: string;
  approvedIndex: number;
}

function toolOf(state: RunState, name: string): ToolSpec {
  const tool = state.agent.tools.find((candidate) => candidate.id === name);
  if (!tool) {
    throw new Error(`outil inconnu de l'agent ${state.agent.id} : ${name}`);
  }
  return tool;
}

function snapshot(state: RunState, status: RunStatus, pending?: ToolCallRecord): AgentRun {
  return {
    runId: state.runId,
    status,
    text: state.text,
    finishReason: null,
    toolResultsText: null,
    traceEvidence: null,
    servedBy: null,
    toolCalls: state.scenario.unreadableTrace ? null : [...state.calls],
    usage: null,
    steps: state.calls.length,
    suspension: pending ? { tool: pending.name, input: pending.input } : null,
  };
}

type Outcome = 'continue' | AgentRun;

async function stepOnce(state: RunState): Promise<Outcome> {
  const step = state.scenario.steps[state.index];
  if ('text' in step) {
    state.text = step.text;
    state.index += 1;
    return 'continue';
  }
  if (state.calls.length >= state.maxSteps) {
    return snapshot(state, 'cut');
  }
  const tool = toolOf(state, step.call.name);
  if (tool.requiresApproval && state.approvedIndex !== state.index) {
    return snapshot(state, 'suspended', step.call);
  }
  await tool.execute(step.call.input, { request: state.request });
  state.calls.push(step.call);
  state.index += 1;
  return 'continue';
}

export async function advance(state: RunState): Promise<AgentRun> {
  while (state.index < state.scenario.steps.length) {
    const outcome = await stepOnce(state);
    if (outcome !== 'continue') {
      return outcome;
    }
  }
  return snapshot(state, 'completed');
}
