import { randomUUID } from 'node:crypto';
import { Agent } from '@mastra/core/agent';
import type {
  AgentRun,
  AgentRunner,
  AgentSpec,
  ChatMessage,
  RunOptions,
} from '../../../shared/agent-runtime';
import { makeModelChain } from '../../../shared/llm/model-fallback';
import { normalizeRun } from './normalize-trace';
import { asRequestContext } from './scope-context';
import { toMastraTool } from './to-mastra-tool';

export interface MastraGenerator {
  generate(messages: unknown, options: unknown): Promise<unknown>;
}

export interface MastraRunnerDeps {
  readonly buildAgent?: (spec: AgentSpec) => MastraGenerator;
}

export function buildMastraAgent(spec: AgentSpec): MastraGenerator {
  const tools = Object.fromEntries(spec.tools.map((tool) => [tool.id, toMastraTool(tool)]));
  return new Agent({
    id: spec.id,
    name: spec.id,
    instructions: spec.instructions,
    model: makeModelChain(),
    tools,
  }) as unknown as MastraGenerator;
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
