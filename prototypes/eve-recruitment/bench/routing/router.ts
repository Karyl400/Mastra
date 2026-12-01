import {
  explainRoute,
  type RouteTier,
} from '../../../../src/features/notification/domain/services/agent-routing';
import type { AgentId } from './exemplars';

export interface Tuning {
  readonly margin: number;
  readonly minScore: number;
}

export type Vectors = Record<AgentId, readonly number[][]>;

const HIGH_PRECISION: ReadonlySet<RouteTier> = new Set([
  'reminder',
  'escape',
  'channel_invite',
  'structural',
]);
const AGENTS: readonly AgentId[] = [
  'onboardingOrchestrator',
  'notificationAgent',
  'knowledgeAgent',
  'recruitmentAgent',
];

const dot = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((sum, v, i) => sum + v * b[i], 0);

export function scoresFor(query: readonly number[], vectors: Vectors): Record<AgentId, number> {
  const out = {} as Record<AgentId, number>;
  for (const agent of AGENTS) out[agent] = Math.max(...vectors[agent].map((v) => dot(query, v)));
  return out;
}

export function keywordOnly(text: string, sticky?: AgentId): AgentId {
  return explainRoute(text, sticky).agentId as AgentId;
}

export function embeddingOnly(scores: Record<AgentId, number>): AgentId {
  return AGENTS.reduce((best, a) => (scores[a] > scores[best] ? a : best));
}

export function hybrid(
  text: string,
  scores: Record<AgentId, number>,
  tuning: Tuning,
  sticky?: AgentId,
): AgentId {
  const keyword = explainRoute(text, sticky);
  if (HIGH_PRECISION.has(keyword.tier)) return keyword.agentId as AgentId;
  const top = embeddingOnly(scores);
  if (scores[top] < tuning.minScore) return keyword.agentId as AgentId;
  if (sticky && scores[top] - scores[sticky] < tuning.margin) return sticky;
  return top;
}

export type Routed = AgentId | 'uncertain';

export interface UncertainTuning extends Tuning {
  readonly gap: number;
}

export function hybridWithUncertainty(
  text: string,
  scores: Record<AgentId, number>,
  tuning: UncertainTuning,
  sticky?: AgentId,
): Routed {
  const keyword = explainRoute(text, sticky);
  if (HIGH_PRECISION.has(keyword.tier)) return keyword.agentId as AgentId;
  const ranked = [...AGENTS].sort((a, b) => scores[b] - scores[a]);
  const [top, second] = ranked;
  if (scores[top] < tuning.minScore) return keyword.agentId as AgentId;
  if (sticky && scores[top] - scores[sticky] < tuning.margin) return sticky;
  if (scores[top] - scores[second] < tuning.gap) return 'uncertain';
  return top;
}
