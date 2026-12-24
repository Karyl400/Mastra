import { logger } from '../../../../shared/logger';
import { sharedQueryEmbedder, type QueryEmbedder } from '../../../../shared/llm/query-embedder';
import {
  createEmbeddingRouter,
  type EmbeddingRouter,
} from '../../application/services/embedding-router';
import { withShadow } from '../../application/services/shadow-router';
import type { RouteEmbedder } from '../../domain/ports/route-embedder.port';

export type SemanticRoutingMode = 'off' | 'shadow' | 'on';

export function semanticRoutingMode(raw = process.env.SEMANTIC_ROUTING): SemanticRoutingMode {
  return raw === 'on' || raw === 'shadow' ? raw : 'off';
}

export function createLocalRouteEmbedder(
  embedder: QueryEmbedder = sharedQueryEmbedder(),
): RouteEmbedder {
  return {
    async embed(texts) {
      try {
        return await embedder.embed(texts);
      } catch (error) {
        logger.warn('Local route embedding failed', { error: String(error) });
        return null;
      }
    },
  };
}

export function buildSemanticRouterFromEnv(
  keyword: EmbeddingRouter,
  mode: SemanticRoutingMode = semanticRoutingMode(),
): EmbeddingRouter | undefined {
  if (mode === 'off') {
    return undefined;
  }
  const semantic = createEmbeddingRouter(createLocalRouteEmbedder());
  return mode === 'on' ? semantic : withShadow(keyword, semantic);
}
