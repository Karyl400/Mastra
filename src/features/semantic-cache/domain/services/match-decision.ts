import type { CachedAnswer } from '../ports/semantic-cache.repository';
import { SECOND_BEST_MARGIN, SIMILARITY_THRESHOLD } from './cache-policy';
import { sameFacts } from './match-verification';

export interface ScoredCandidate {
  readonly entry: CachedAnswer;
  readonly similarity: number;
}

export type MissReason = 'empty' | 'below_threshold' | 'ambiguous' | 'facts_differ';

export type MatchDecision =
  | { readonly kind: 'hit'; readonly entry: CachedAnswer; readonly similarity: number }
  | { readonly kind: 'miss'; readonly reason: MissReason; readonly best?: number };

export function decideMatch(question: string, scored: readonly ScoredCandidate[]): MatchDecision {
  const ranked = [...scored].sort((a, b) => b.similarity - a.similarity);
  const best = ranked[0];
  if (!best) {
    return { kind: 'miss', reason: 'empty' };
  }
  if (best.similarity < SIMILARITY_THRESHOLD) {
    return { kind: 'miss', reason: 'below_threshold', best: best.similarity };
  }
  const rival = ranked.find((other) => other !== best && other.entry.answer !== best.entry.answer);
  if (rival && best.similarity - rival.similarity < SECOND_BEST_MARGIN) {
    return { kind: 'miss', reason: 'ambiguous', best: best.similarity };
  }
  if (!sameFacts(question, best.entry.question)) {
    return { kind: 'miss', reason: 'facts_differ', best: best.similarity };
  }
  return { kind: 'hit', entry: best.entry, similarity: best.similarity };
}
