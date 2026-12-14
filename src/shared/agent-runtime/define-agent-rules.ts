import { MAX_TOOLS_PER_AGENT } from './ports/agent-spec';
import type { ToolSpec } from './ports/tool-spec';

export const AGGREGATE_READ_TOOLS: ReadonlySet<string> = new Set([
  'getChannelHistory',
  'getUserConversations',
]);

export function assertToolCeiling(agentId: string, tools: readonly ToolSpec[]): void {
  if (tools.length > MAX_TOOLS_PER_AGENT) {
    throw new Error(`${agentId} : au plus ${MAX_TOOLS_PER_AGENT} outils (reçu ${tools.length})`);
  }
}

export function assertExternalWritesGuarded(agentId: string, tools: readonly ToolSpec[]): void {
  for (const tool of tools) {
    if (tool.effect === 'write-external' && !tool.requiresApproval && !tool.requiredRight) {
      throw new Error(
        `${agentId} : ${tool.id} est write-external sans approbation ni droit requis`,
      );
    }
  }
}

export function assertNoAggregateReadWithExternalWrite(
  agentId: string,
  tools: readonly ToolSpec[],
): void {
  const aggregates = tools.some((tool) => AGGREGATE_READ_TOOLS.has(tool.id));
  const external = tools.some((tool) => tool.effect === 'write-external');
  if (aggregates && external) {
    throw new Error(`${agentId} : lecture agrégée et écriture externe ne se combinent pas`);
  }
}
