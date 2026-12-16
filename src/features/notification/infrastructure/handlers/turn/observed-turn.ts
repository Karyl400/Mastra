import type { RouteExplanation } from '../../../domain/services/agent-routing';
import type { RouteDecision } from '../../../domain/services/routing/route-decision';
import type { TurnSnapshot } from '../../../../../shared/observability/turn-recorder';

export interface ObservedTurn {
  readonly route: RouteExplanation | null;
  readonly decision?: RouteDecision | null;
  readonly threadKey: string;
  readonly turn: TurnSnapshot | null;
  readonly cachedInputTokens: number | null;
  readonly ungrounded: { readonly checked: number; readonly missing: number };
  readonly surface: 'dm' | 'channel';
  readonly accessLevel: string | null;
}

export function observedDetails(observed: ObservedTurn): Record<string, unknown> {
  return {
    route: observed.route
      ? { tier: observed.route.tier, requiredTool: observed.route.requiredTool }
      : null,
    routing: observed.decision ?? null,
    threadKey: observed.threadKey,
    failedLinks: observed.turn?.failedLinks ?? [],
    toolSpans: observed.turn?.toolSpans ?? [],
    cachedInputTokens: observed.cachedInputTokens,
    ungrounded: observed.ungrounded,
    surface: observed.surface,
    accessLevel: observed.accessLevel,
  };
}
