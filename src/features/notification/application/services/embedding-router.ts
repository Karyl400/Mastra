import { logger } from '../../../../shared/logger';
import type { RouteEmbedder } from '../../domain/ports/route-embedder.port';
import { routeToAgent } from '../../domain/services/agent-routing';
import { chooseHybridRoute, scoreAgents } from '../../domain/services/routing/hybrid-route';
import { embedExemplars } from './exemplar-vectors';

export interface EmbeddingRouter {
  route(text: string, stickyAgentId?: string): Promise<string>;
}

export const keywordRouter: EmbeddingRouter = {
  route: async (text, stickyAgentId) => routeToAgent(text, stickyAgentId),
};

async function hybridRoute(
  embedder: RouteEmbedder,
  vectors: Awaited<ReturnType<typeof embedExemplars>>,
  input: { text: string; sticky?: string },
): Promise<string> {
  const [query] = (vectors && (await embedder.embed([input.text]))) || [];
  return vectors && query
    ? chooseHybridRoute(input.text, scoreAgents(query, vectors), input.sticky)
    : routeToAgent(input.text, input.sticky);
}

export function createEmbeddingRouter(embedder: RouteEmbedder): EmbeddingRouter {
  let exemplars: ReturnType<typeof embedExemplars> | null = null;
  const load = () => (exemplars ??= embedExemplars(embedder));
  return {
    async route(text, sticky) {
      try {
        const vectors = await load();
        exemplars = vectors ? exemplars : null;
        return await hybridRoute(embedder, vectors, { text, sticky });
      } catch (error) {
        exemplars = null;
        logger.warn('Embedding routing unavailable — keyword route kept', { error });
        return routeToAgent(text, sticky);
      }
    },
  };
}
