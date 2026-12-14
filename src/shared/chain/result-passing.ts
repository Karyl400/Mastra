import { AGENT_TOOLS, isActingTool } from '../agent-capabilities';

export const UNTRUSTED_CONTENT_TOOLS: readonly string[] = [
  'getChannelHistory',
  'getUserConversations',
  'searchKnowledge',
  'readAttachment',
];

function toolsOf(agentId: string): readonly string[] {
  return Object.hasOwn(AGENT_TOOLS, agentId) ? AGENT_TOOLS[agentId] : [];
}

export function mayPassResult(producerAgentId: string, consumerAgentId: string): boolean {
  const readsUntrusted = toolsOf(producerAgentId).some((t) => UNTRUSTED_CONTENT_TOOLS.includes(t));
  const writes = toolsOf(consumerAgentId).some((t) => isActingTool(t));
  return !(readsUntrusted && writes);
}
