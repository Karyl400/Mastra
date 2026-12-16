import { logger } from '../../../../shared/logger';
import type { RouteEmbedder } from '../../domain/ports/route-embedder.port';
import {
  decideHybridRoute,
  keywordDecision,
  scoreAgents,
  type RouteDecision,
} from '../../domain/services/routing/hybrid-route';
import { embedExemplars } from './exemplar-vectors';

export interface EmbeddingRouter {
  decide(text: string, stickyAgentId?: string): Promise<RouteDecision>;
  route(text: string, stickyAgentId?: string): Promise<string>;
}

const withRoute = (decide: EmbeddingRouter['decide']): EmbeddingRouter => ({
  decide,
  route: async (text, sticky) => (await decide(text, sticky)).agentId,
});

export const keywordRouter: EmbeddingRouter = withRoute(async (text, sticky) =>
  keywordDecision(text, sticky, 'keyword_fallback'),
);

async function hybridDecision(
  embedder: RouteEmbedder,
  vectors: Awaited<ReturnType<typeof embedExemplars>>,
  input: { text: string; sticky?: string },
): Promise<RouteDecision> {
  const [query] = (vectors && (await embedder.embed([input.text]))) || [];
  return vectors && query
    ? decideHybridRoute(input.text, scoreAgents(query, vectors), input.sticky)
    : keywordDecision(input.text, input.sticky, 'keyword_fallback');
}

export function createEmbeddingRouter(embedder: RouteEmbedder): EmbeddingRouter {
  let exemplars: ReturnType<typeof embedExemplars> | null = null;
  const load = () => (exemplars ??= embedExemplars(embedder));
  return withRoute(async (text, sticky) => {
    try {
      const vectors = await load();
      exemplars = vectors ? exemplars : null;
      return await hybridDecision(embedder, vectors, { text, sticky });
    } catch (error) {
      exemplars = null;
      logger.warn('Embedding routing unavailable — keyword route kept', { error });
      return keywordDecision(text, sticky, 'keyword_fallback');
    }
  });
}
