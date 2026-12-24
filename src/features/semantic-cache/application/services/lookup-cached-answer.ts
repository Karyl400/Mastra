import type { QuestionEmbedder } from '../../domain/ports/question-embedder';
import type { SemanticCacheRepository } from '../../domain/ports/semantic-cache.repository';
import {
  decideMatch,
  type MatchDecision,
  type MissReason,
} from '../../domain/services/match-decision';
import { normalizeQuestion } from '../../domain/services/question-normalizer';
import { cosineSimilarity } from '../../domain/services/vector-similarity';

export type LookupOutcome =
  | {
      readonly kind: 'hit';
      readonly id: string;
      readonly answer: string;
      readonly similarity: number;
    }
  | { readonly kind: 'miss'; readonly reason: MissReason | 'embed_failed'; readonly best?: number };

export interface CacheDeps {
  readonly repository: SemanticCacheRepository;
  readonly embedder: QuestionEmbedder;
}

function toOutcome(decision: MatchDecision): LookupOutcome {
  if (decision.kind === 'miss') {
    return { kind: 'miss', reason: decision.reason, best: decision.best };
  }
  const { entry, similarity } = decision;
  return { kind: 'hit', id: entry.id, answer: entry.answer, similarity };
}

export async function lookupCachedAnswer(
  deps: CacheDeps,
  question: string,
  scope: string,
  now: Date,
): Promise<LookupOutcome> {
  const entries = await deps.repository.findByScope(scope, now);
  const wanted = normalizeQuestion(question);
  const exact = entries.find((entry) => normalizeQuestion(entry.question) === wanted);
  if (exact) {
    return { kind: 'hit', id: exact.id, answer: exact.answer, similarity: 1 };
  }
  if (entries.length === 0) {
    return { kind: 'miss', reason: 'empty' };
  }
  const [vector] = await deps.embedder.embed([wanted]).catch(() => []);
  if (!vector) {
    return { kind: 'miss', reason: 'embed_failed' };
  }
  const decision = decideMatch(
    question,
    entries.map((entry) => ({ entry, similarity: cosineSimilarity(vector, entry.embedding) })),
  );
  return toOutcome(decision);
}
