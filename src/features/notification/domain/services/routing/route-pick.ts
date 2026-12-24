import type { RouteTier } from '../agent-routing';
import { ROUTING_EXEMPLARS, type RoutedAgentId } from './routing-exemplars';
import type { RouteSource } from './route-decision';

export const HYBRID_MARGIN = 0.02;
export const HYBRID_MIN_SCORE = 0.82;

export type Scores = Record<RoutedAgentId, number>;

const KEYWORD_TIERS: ReadonlySet<RouteTier> = new Set([
  'reminder',
  'escape',
  'channel_invite',
  'structural',
  'topic',
  'sticky_overridden',
]);

const AGENTS = Object.keys(ROUTING_EXEMPLARS) as RoutedAgentId[];

const round = (value: number): number => Math.round(value * 1000) / 1000;

export function seenScores(scores: Scores, sticky: RoutedAgentId | undefined) {
  const top = AGENTS.reduce((best, agent) => (scores[agent] > scores[best] ? agent : best));
  return {
    topAgent: top,
    topScore: round(scores[top]),
    stickyScore: sticky && sticky in scores ? round(scores[sticky]) : null,
  };
}

export function pickSource(
  tier: RouteTier,
  seen: ReturnType<typeof seenScores>,
): Exclude<RouteSource, 'keyword_fallback'> {
  if (KEYWORD_TIERS.has(tier)) {
    return 'keyword_tier';
  }
  if (seen.topScore < HYBRID_MIN_SCORE) {
    return 'low_score';
  }
  const gap = seen.stickyScore === null ? Infinity : seen.topScore - seen.stickyScore;
  return gap < HYBRID_MARGIN ? 'sticky_margin' : 'embedding';
}
