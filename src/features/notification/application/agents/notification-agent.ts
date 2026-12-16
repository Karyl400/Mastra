import { defineAgent, type AgentSpec, type ToolSpec } from '../../../../shared/agent-runtime';
import { buildAgentInstructions } from '../../../../shared/security/llm-guardrail';
import {
  AGENT_STYLE_BLOCK,
  AGENT_ANTI_INVENTION_BLOCK,
  agentToolBoundary,
} from '../../../../shared/agent-style';

export function makeNotificationAgent(tools: Readonly<Record<string, ToolSpec>>): AgentSpec {
  return defineAgent({
    id: 'notificationAgent',
    instructions: buildAgentInstructions(`
Chez Kisso, tu t'occupes des messages et des rappels : vérifie l'historique avant d'envoyer (doublons).

${agentToolBoundary(tools)}

${AGENT_STYLE_BLOCK}

${AGENT_ANTI_INVENTION_BLOCK}`),
    tools: Object.values(tools),
  });
}
