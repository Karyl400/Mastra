import { defineAgent, type AgentSpec, type ToolSpec } from '../../../../shared/agent-runtime';
import { buildAgentInstructions } from '../../../../shared/security/llm-guardrail';
import {
  AGENT_STYLE_BLOCK,
  AGENT_ANTI_INVENTION_BLOCK,
  agentToolBoundary,
} from '../../../../shared/agent-style';
import {
  RESEARCH_AGENT_ID,
  assertOnlyResearchTools,
} from '../../domain/services/web-search-policy';
import { RESEARCH_PROMPT } from '../services/research-prompt';

export function makeResearchAgent(tools: Readonly<Record<string, ToolSpec>>): AgentSpec {
  assertOnlyResearchTools(Object.keys(tools));

  return defineAgent({
    id: RESEARCH_AGENT_ID,
    instructions: buildAgentInstructions(
      `${RESEARCH_PROMPT}\n\n${agentToolBoundary(tools)}\n\n${AGENT_STYLE_BLOCK}\n\n${AGENT_ANTI_INVENTION_BLOCK}`,
    ),
    tools: Object.values(tools),
  });
}
