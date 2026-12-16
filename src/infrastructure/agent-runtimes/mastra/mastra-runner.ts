import { randomUUID } from 'node:crypto';
import type {
  AgentRun,
  AgentRunner,
  AgentSpec,
  ChatMessage,
  RunOptions,
} from '../../../shared/agent-runtime';
import { createMastraAgent } from './mastra-agent';
import { normalizeRun } from './normalize-trace';
import { asRequestContext } from './scope-context';

export interface MastraGenerator {
  generate(messages: unknown, options: unknown): Promise<unknown>;
}

export interface MastraRunnerDeps {
  readonly buildAgent?: (spec: AgentSpec) => MastraGenerator;
}

export function buildMastraAgent(spec: AgentSpec): MastraGenerator {
  return createMastraAgent(spec) as unknown as MastraGenerator;
}

export class MastraRunner implements AgentRunner {
  readonly capabilities = { resume: false, classify: false };
  private readonly agents = new Map<string, MastraGenerator>();

  constructor(private readonly deps: MastraRunnerDeps = {}) {}

  async run(
    spec: AgentSpec,
    messages: readonly ChatMessage[],
    options: RunOptions,
  ): Promise<AgentRun> {
    const maxSteps = options.bounds?.maxSteps ?? spec.bounds.maxSteps;
    const deadlineMs = options.bounds?.deadlineMs ?? spec.bounds.deadlineMs;
    const response = await this.agentFor(spec).generate(messages, {
      requestContext: asRequestContext(options.request),
      maxSteps,
      abortSignal: AbortSignal.timeout(deadlineMs),
    });
    return normalizeRun(response, randomUUID(), maxSteps);
  }

  async resume(): Promise<AgentRun> {
    throw new Error(
      'MastraRunner ne sait pas reprendre un run suspendu (capabilities.resume = false)',
    );
  }

  private agentFor(spec: AgentSpec): MastraGenerator {
    const cached = this.agents.get(spec.id);
    if (cached) {
      return cached;
    }
    const built = (this.deps.buildAgent ?? buildMastraAgent)(spec);
    this.agents.set(spec.id, built);
    return built;
  }
}
