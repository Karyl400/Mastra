import {
  makeSemanticCache,
  type SemanticCache,
} from '../features/semantic-cache/application/services/semantic-cache';
import { semanticCacheMode } from '../features/semantic-cache/domain/services/cache-policy';
import { LocalTextEmbedder } from '../features/attachment/infrastructure/services/local-text-embedder';
import { registerQueryEmbedder } from '../shared/llm/query-embedder';
import { DrizzleSemanticCacheRepository } from '../features/semantic-cache/infrastructure/repositories/drizzle-semantic-cache.repository';

const queryEmbedder = new LocalTextEmbedder().asQueryEmbedder();
registerQueryEmbedder(queryEmbedder);

export function cacheGeneration(env: NodeJS.ProcessEnv = process.env): string {
  return env.SEMANTIC_CACHE_GENERATION?.trim() || env.APP_VERSION?.trim() || 'dev';
}

export function buildSemanticCache(): SemanticCache | null {
  const mode = semanticCacheMode();
  if (mode === 'off') {
    return null;
  }
  return makeSemanticCache({
    mode,
    generation: cacheGeneration(),
    repository: new DrizzleSemanticCacheRepository(),
    embedder: queryEmbedder,
  });
}
