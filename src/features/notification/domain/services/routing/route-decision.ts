import { explainRoute } from '../agent-routing';

export type RouteSource =
  'keyword_tier' | 'embedding' | 'sticky_margin' | 'low_score' | 'keyword_fallback';

export interface RouteDecision {
  readonly agentId: string;
  readonly source: RouteSource;
  readonly topAgent: string | null;
  readonly topScore: number | null;
  readonly stickyScore: number | null;
}

export function keywordDecision(
  text: string,
  stickyAgentId: string | undefined,
  source: RouteSource,
): RouteDecision {
  return {
    agentId: explainRoute(text, stickyAgentId).agentId,
    source,
    topAgent: null,
    topScore: null,
    stickyScore: null,
  };
}
