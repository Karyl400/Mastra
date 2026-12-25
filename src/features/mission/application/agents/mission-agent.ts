import { defineAgent, type AgentSpec, type ToolSpec } from '../../../../shared/agent-runtime';
import { buildAgentInstructions } from '../../../../shared/security/llm-guardrail';
import {
  AGENT_STYLE_BLOCK,
  AGENT_ANTI_INVENTION_BLOCK,
  agentToolBoundary,
} from '../../../../shared/agent-style';
import { MISSION_PROMPT } from '../services/mission-prompt';

export const MISSION_AGENT_ID = 'missionAgent';

export function makeMissionAgent(tools: Readonly<Record<string, ToolSpec>>): AgentSpec {
  return defineAgent({
    id: MISSION_AGENT_ID,
    instructions: buildAgentInstructions(
      `${MISSION_PROMPT}\n\n${agentToolBoundary(tools)}\n\n${AGENT_STYLE_BLOCK}\n\n${AGENT_ANTI_INVENTION_BLOCK}`,
    ),
    tools: Object.values(tools),
  });
}
