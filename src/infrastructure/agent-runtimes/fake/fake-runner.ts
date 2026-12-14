import { randomUUID } from 'node:crypto';
import type {
  AgentRun,
  AgentRunner,
  AgentSpec,
  ApprovalDecision,
  ChatMessage,
  RunOptions,
} from '../../../shared/agent-runtime';
import { advance, type RunState } from './fake-execution';
import type { Scenario } from './scenario';

export class FakeRunner implements AgentRunner {
  readonly capabilities = { resume: true, classify: false };
  private readonly suspended = new Map<string, RunState>();

  constructor(private readonly scenario: Scenario) {}

  async run(
    agent: AgentSpec,
    _messages: readonly ChatMessage[],
    options: RunOptions,
  ): Promise<AgentRun> {
    const state: RunState = {
      runId: randomUUID(),
      agent,
      request: options.request,
      scenario: this.scenario,
      maxSteps: options.bounds?.maxSteps ?? agent.bounds.maxSteps,
      calls: [],
      index: 0,
      text: '',
      approvedIndex: -1,
    };
    return this.settle(state);
  }

  async resume(runId: string, decision: ApprovalDecision): Promise<AgentRun> {
    const state = this.suspended.get(runId);
    if (!state) {
      throw new Error(`aucun run suspendu : ${runId}`);
    }
    if (decision === 'approve') {
      state.approvedIndex = state.index;
    } else {
      state.index += 1;
    }
    return this.settle(state);
  }

  private async settle(state: RunState): Promise<AgentRun> {
    const run = await advance(state);
    if (run.status === 'suspended') {
      this.suspended.set(state.runId, state);
    } else {
      this.suspended.delete(state.runId);
    }
    return run;
  }
}
