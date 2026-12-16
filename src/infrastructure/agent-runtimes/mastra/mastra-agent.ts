import { Agent } from '@mastra/core/agent';
import type { AgentSpec } from '../../../shared/agent-runtime';
import { makeModelChain } from '../../../shared/llm/model-fallback';
import { markStepOutcomes } from '../../../shared/tool-step-outcome';
import { toMastraTools } from './to-mastra-tools';

export function createMastraAgent(spec: AgentSpec): Agent {
  const tools = markStepOutcomes(
    toMastraTools(Object.fromEntries(spec.tools.map((tool) => [tool.id, tool]))),
  );
  return new Agent({
    id: spec.id,
    name: spec.id,
    instructions: spec.instructions,
    model: makeModelChain(),
    tools,
  });
}
