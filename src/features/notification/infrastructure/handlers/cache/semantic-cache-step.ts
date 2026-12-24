import { errorMessage } from '../../../../../shared/errors';
import { logger } from '../../../../../shared/logger';
import type { LookupOutcome } from '../../../../semantic-cache/application/services/lookup-cached-answer';
import type { SemanticCache } from '../../../../semantic-cache/application/services/semantic-cache';
import type { AgentPipelineContext, SlackHandlerInternals } from '../handler-internals';
import type { AgentTurnState } from '../turn/agent-turn-state';
import { eligible, recordCacheEvent, scopeParts } from './cache-turn';

async function serveOrShadow(
  self: SlackHandlerInternals,
  cache: SemanticCache,
  found: Extract<LookupOutcome, { kind: 'hit' }>,
  state: AgentTurnState,
): Promise<string | undefined> {
  const serving = cache.mode === 'on';
  recordCacheEvent(self, {
    phase: 'lookup',
    outcome: serving ? 'served' : 'shadow_hit',
    similarity: found.similarity,
    agentId: state.agentId,
  });
  if (!serving) {
    state.cacheShadow = { answer: found.answer, similarity: found.similarity };
    return undefined;
  }
  await cache.noteServed(found.id);
  return found.answer;
}

export async function probeCache(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
  agentId: string,
): Promise<string | undefined> {
  const parts = scopeParts(ctx, agentId);
  if (!self.semanticCache || !parts || !eligible(ctx)) {
    return undefined;
  }
  try {
    const found = await self.semanticCache.lookup(ctx.text, parts);
    if (found.kind === 'hit') {
      return await serveOrShadow(self, self.semanticCache, found, state);
    }
    recordCacheEvent(self, {
      phase: 'lookup',
      outcome: 'miss',
      reason: found.reason,
      best: found.best,
      agentId,
    });
  } catch (error) {
    logger.warn('Cache sémantique indisponible — le modèle répond', { error: errorMessage(error) });
  }
  return undefined;
}
