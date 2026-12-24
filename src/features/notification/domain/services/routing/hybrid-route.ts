import { webSearchEnabled } from '../../../../../shared/agent-capabilities';
import { explainRoute } from '../agent-routing';
import type { RouteDecision } from './route-decision';
import { pickSource, seenScores, type Scores } from './route-pick';
import { ROUTING_EXEMPLARS, type RoutedAgentId } from './routing-exemplars';

export { HYBRID_MARGIN, HYBRID_MIN_SCORE } from './route-pick';
export { keywordDecision, type RouteDecision, type RouteSource } from './route-decision';

export type ExemplarVectors = Record<RoutedAgentId, readonly (readonly number[])[]>;

const AGENTS = Object.keys(ROUTING_EXEMPLARS) as RoutedAgentId[];

const dot = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((sum, value, index) => sum + value * b[index], 0);

export function scoreAgents(query: readonly number[], vectors: ExemplarVectors): Scores {
  const scores = {} as Scores;
  for (const agent of AGENTS) {
    scores[agent] = Math.max(...vectors[agent].map((vector) => dot(query, vector)));
  }
  return scores;
}

export function decideHybridRoute(
  text: string,
  scores: Scores,
  stickyAgentId?: string,
): RouteDecision {
  const keyword = explainRoute(text, stickyAgentId);
  const usable = webSearchEnabled() ? scores : { ...scores, researchAgent: -1 };
  const seen = seenScores(usable, stickyAgentId as RoutedAgentId | undefined);
  const source = pickSource(keyword.tier, seen);
  const chosen = {
    keyword_tier: keyword.agentId,
    low_score: keyword.agentId,
    sticky_margin: stickyAgentId,
    embedding: seen.topAgent,
  }[source];
  return { agentId: chosen ?? keyword.agentId, source, ...seen };
}

export const chooseHybridRoute = (text: string, scores: Scores, stickyAgentId?: string): string =>
  decideHybridRoute(text, scores, stickyAgentId).agentId;
