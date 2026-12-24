export type SemanticCacheMode = 'off' | 'shadow' | 'on';

export const SIMILARITY_THRESHOLD = 0.92;
export const SECOND_BEST_MARGIN = 0.02;
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_CACHED_ANSWER_LENGTH = 1500;
export const MAX_CACHED_QUESTION_LENGTH = 300;

export function semanticCacheMode(env: NodeJS.ProcessEnv = process.env): SemanticCacheMode {
  const value = env.SEMANTIC_CACHE?.trim().toLowerCase();
  return value === 'shadow' || value === 'on' ? value : 'off';
}
