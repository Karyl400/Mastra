import { AUDIT_ACTIONS } from '../../../../../shared/audit-actions';
import { answerOverlap } from '../../../../semantic-cache/domain/services/answer-overlap';
import type { RememberOutcome } from '../../../../semantic-cache/application/services/remember-answer';
import type { AgentTurnState } from '../turn/agent-turn-state';
import type { AgentPipelineContext, SlackHandlerInternals } from '../handler-internals';

export function scopeParts(ctx: AgentPipelineContext, agentId: string) {
  return ctx.accessLevel === undefined ? undefined : { agentId, accessLevel: ctx.accessLevel };
}

export function eligible(ctx: AgentPipelineContext): boolean {
  return (
    ctx.history.length === 0 &&
    !ctx.pendingEmailReminder &&
    !ctx.onboardingReminder &&
    !ctx.forcedAgentId
  );
}

export function recordCacheEvent(self: SlackHandlerInternals, details: Record<string, unknown>) {
  void self
    .audit({
      action: AUDIT_ACTIONS.semanticCache,
      actorId: 'system',
      actorType: 'system',
      details,
    })
    .catch(() => undefined);
}

export function recordShadowComparison(
  self: SlackHandlerInternals,
  state: AgentTurnState,
  turn: { agentId: string; answer: string },
): void {
  if (state.cacheShadow) {
    const { similarity } = state.cacheShadow;
    const overlap = answerOverlap(state.cacheShadow.answer, turn.answer);
    recordCacheEvent(self, { phase: 'compare', overlap, similarity, agentId: turn.agentId });
  }
}

export function recordStoreOutcome(
  self: SlackHandlerInternals,
  agentId: string,
  outcome: RememberOutcome,
): void {
  const reason = outcome.stored ? undefined : outcome.reason;
  recordCacheEvent(self, { phase: 'store', stored: outcome.stored, reason, agentId });
}
