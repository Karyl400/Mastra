import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import { errorMessage, SecurityBlockError } from '../../../../shared/errors';
import { isActingTool } from '../../../../shared/agent-capabilities';
import { classifyServedModel } from '../../../../shared/llm/served-by';
import type { RouteExplanation } from '../../domain/services/agent-routing';
import { turnOfError, type TurnSnapshot } from '../../../../shared/observability/turn-recorder';
import { threadKey } from '../../../../shared/observability/thread-key';
import type { TurnTimings } from './agent-turn-timings';
import type { SlackHandlerInternals } from './handler-internals';

export interface ObservedTurn {
  readonly route: RouteExplanation | null;
  readonly threadKey: string;
  readonly turn: TurnSnapshot | null;
  readonly cachedInputTokens: number | null;
  readonly ungrounded: { readonly checked: number; readonly missing: number };
  readonly surface: 'dm' | 'channel';
  readonly accessLevel: string | null;
}

function observedDetails(observed: ObservedTurn): Record<string, unknown> {
  return {
    route: observed.route
      ? { tier: observed.route.tier, requiredTool: observed.route.requiredTool }
      : null,
    threadKey: observed.threadKey,
    failedLinks: observed.turn?.failedLinks ?? [],
    toolSpans: observed.turn?.toolSpans ?? [],
    cachedInputTokens: observed.cachedInputTokens,
    ungrounded: observed.ungrounded,
    surface: observed.surface,
    accessLevel: observed.accessLevel,
  };
}

export function describeAgentRun(run: {
  toolCalls: string[] | null;
  durationMs: number;
  steps: number | null;
  inputTokens: number | null;
  unsupportedClaim: string | null;
  deliveryPromise: string | null;
  truncated: boolean;
  redacted: number;
  servedBy?: string | null;
  outputTokens?: number | null;
  timings?: TurnTimings;
  observed?: ObservedTurn;
}): { status: 'success' | 'failure'; details: Record<string, unknown> } {
  const called = run.toolCalls;

  return {
    status: (run.unsupportedClaim ?? run.deliveryPromise) ? 'failure' : 'success',
    details: {
      toolCalls: called,
      actedOn: called === null ? null : called.filter(isActingTool),
      durationMs: run.durationMs,
      steps: run.steps,
      inputTokens: run.inputTokens,
      unsupportedClaim: run.unsupportedClaim,
      deliveryPromise: run.deliveryPromise,
      truncated: run.truncated,
      redacted: run.redacted,
      servedBy: run.servedBy ?? null,
      servedLink: classifyServedModel(run.servedBy ?? null),
      outputTokens: run.outputTokens ?? null,
      queueMs: run.timings?.queueMs ?? null,
      firstSignalMs: run.timings?.firstSignalMs ?? null,
      modelMs: run.timings?.modelMs ?? null,
      postMs: run.timings?.postMs ?? null,
      ...(run.observed ? observedDetails(run.observed) : {}),
    },
  };
}

export function auditAgentRun(
  self: SlackHandlerInternals,
  entry: {
    user?: string;
    agentId: string;
    status: 'success' | 'failure' | 'denied';
    errorMessage?: string;
    details: Record<string, unknown>;
  },
): void {
  void self.audit({
    action: AUDIT_ACTIONS.agentRun,
    actorId: entry.user ?? 'unknown',
    status: entry.status,
    resourceType: 'Agent',
    resourceId: entry.agentId,
    ...(entry.errorMessage ? { errorMessage: entry.errorMessage } : {}),
    details: entry.details,
  });
}

export function auditFailedRun(
  self: SlackHandlerInternals,
  run: {
    user?: string;
    agentId: string;
    error: unknown;
    phase: string;
    startedAt: number;
    conversationId?: string;
  },
): void {
  const blocked = run.error instanceof SecurityBlockError;
  const turn = turnOfError(run.error);

  auditAgentRun(self, {
    user: run.user,
    agentId: run.agentId,
    status: blocked ? 'denied' : 'failure',
    errorMessage: errorMessage(run.error),
    details: {
      phase: run.phase,
      durationMs: Date.now() - run.startedAt,
      blocked,
      ...(run.conversationId ? { threadKey: threadKey(run.conversationId) } : {}),
      ...(turn ? { failedLinks: turn.failedLinks, toolSpans: turn.toolSpans } : {}),
    },
  });
}
