import { explainRoute, type RouteTier } from '../agent-routing';
import { ROUTING_EXEMPLARS, type RoutedAgentId } from './routing-exemplars';

export const HYBRID_MARGIN = 0.12;
export const HYBRID_MIN_SCORE = 0.6;

export type ExemplarVectors = Record<RoutedAgentId, readonly (readonly number[])[]>;

const KEYWORD_TIERS: ReadonlySet<RouteTier> = new Set([
  'reminder',
  'escape',
  'channel_invite',
  'structural',
]);

const AGENTS = Object.keys(ROUTING_EXEMPLARS) as RoutedAgentId[];

const dot = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((sum, value, index) => sum + value * b[index], 0);

export function scoreAgents(
  query: readonly number[],
  vectors: ExemplarVectors,
): Record<RoutedAgentId, number> {
  const scores = {} as Record<RoutedAgentId, number>;
  for (const agent of AGENTS) {
    scores[agent] = Math.max(...vectors[agent].map((vector) => dot(query, vector)));
  }
  return scores;
}

export function chooseHybridRoute(
  text: string,
  scores: Record<RoutedAgentId, number>,
  stickyAgentId?: string,
): string {
  const keyword = explainRoute(text, stickyAgentId);
  if (KEYWORD_TIERS.has(keyword.tier)) {
    return keyword.agentId;
  }
  const top = AGENTS.reduce((best, agent) => (scores[agent] > scores[best] ? agent : best));
  if (scores[top] < HYBRID_MIN_SCORE) {
    return keyword.agentId;
  }
  const sticky = stickyAgentId as RoutedAgentId | undefined;
  if (sticky && sticky in scores && scores[top] - scores[sticky] < HYBRID_MARGIN) {
    return sticky;
  }
  return top;
}
