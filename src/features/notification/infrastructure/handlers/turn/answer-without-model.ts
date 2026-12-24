import { logger } from '../../../../../shared/logger';
import type {
  AgentPipelineContext,
  SlackHandlerInternals,
  StepOutcome,
} from '../handler-internals';
import { managerOnlyRefusal } from '../../../domain/services/manager-only-agents';
import { probeCache } from '../cache/semantic-cache-step';
import type { AgentTurnState } from './agent-turn-state';
import type { turnRecorder } from '../conversation-memory';

export async function answerWithoutModel(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  run: { agentId: string; remember: ReturnType<typeof turnRecorder> },
  shortcut: { text: string; reason: string },
): Promise<StepOutcome> {
  logger.info('Réponse rendue sans appel de modèle', {
    agentId: run.agentId,
    channel: ctx.channel,
    reason: shortcut.reason,
  });
  await run.remember(self, {
    conversationId: ctx.conversationId,
    role: 'assistant',
    content: shortcut.text,
    agentId: run.agentId,
    slackUserId: null,
  });
  await ctx.progress.resolve(shortcut.text);
  return 'served';
}

export async function shortcutAnswer(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
  agentId: string,
): Promise<{ text: string; reason: string } | undefined> {
  const refusal = managerOnlyRefusal(agentId, ctx.accessLevel);
  if (refusal) {
    return { text: refusal, reason: 'manager_only' };
  }
  const cached = await probeCache(self, ctx, state, agentId);
  return cached ? { text: cached, reason: 'semantic_cache' } : undefined;
}
