import { errorMessage } from '../../../../../shared/errors';
import { logger } from '../../../../../shared/logger';
import type { AgentPipelineContext, SlackHandlerInternals } from '../handler-internals';
import type { AgentTurnState } from '../turn/agent-turn-state';
import { eligible, recordShadowComparison, recordStoreOutcome, scopeParts } from './cache-turn';

export async function learnFromTurn(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
  turn: { agentId: string; answer: string; toolCalls: readonly string[] | null },
): Promise<void> {
  const { agentId, answer, toolCalls } = turn;
  const parts = scopeParts(ctx, agentId);
  if (!self.semanticCache || !parts || !eligible(ctx)) {
    return;
  }
  try {
    recordShadowComparison(self, state, turn);
    const identity = await ctx.requesterIdentity;
    const input = {
      question: ctx.text,
      answer,
      toolCalls,
      hasHistory: ctx.history.length > 0,
      requesterNames: [identity.displayName],
    };
    const stored = await self.semanticCache.remember(input, parts);
    recordStoreOutcome(self, agentId, stored);
  } catch (error) {
    logger.warn('Écriture du cache sémantique abandonnée', { error: errorMessage(error) });
  }
}
