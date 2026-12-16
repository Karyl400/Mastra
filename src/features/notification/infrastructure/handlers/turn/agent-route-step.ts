import { logger } from '../../../../../shared/logger';
import { explainRoute } from '../../../domain/services/agent-routing';
import type { RouteDecision } from '../../../domain/services/routing/route-decision';
import type { AgentPipelineContext, SlackHandlerInternals } from '../handler-internals';
import type { AgentTurnState } from './agent-turn-state';

function logRoute(ctx: AgentPipelineContext, agentId: string, decision: RouteDecision | null) {
  const sticky = ctx.history.at(-1)?.agentId;
  logger.info('Routing to agent', {
    agentId,
    stickyAgentId: sticky ?? null,
    sticky: Boolean(sticky) && agentId === sticky,
    historyTurns: ctx.history.length,
    routeSource: decision?.source ?? 'forced',
    routeTopScore: decision?.topScore ?? null,
  });
}

export async function chooseAgent(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
): Promise<string> {
  const sticky = ctx.history.at(-1)?.agentId;
  const decision = ctx.forcedAgentId ? null : await self.embeddingRouter.decide(ctx.text, sticky);
  const agentId = ctx.forcedAgentId ?? decision?.agentId ?? 'onboardingOrchestrator';
  const explanation = explainRoute(ctx.text, sticky);
  state.route = explanation.agentId === agentId ? explanation : null;
  Object.assign(state, { agentId, decision });
  logRoute(ctx, agentId, decision);
  return agentId;
}
