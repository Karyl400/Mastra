import { logger } from '../../../../shared/logger';
import type { EmbeddingRouter } from './embedding-router';

export function withShadow(live: EmbeddingRouter, shadow: EmbeddingRouter): EmbeddingRouter {
  return {
    route: (text, sticky) => live.route(text, sticky),
    async decide(text, sticky) {
      const kept = await live.decide(text, sticky);
      void shadow
        .decide(text, sticky)
        .then((would) =>
          logger.info('Semantic routing (shadow)', {
            keptAgentId: kept.agentId,
            wouldAgentId: would.agentId,
            wouldSource: would.source,
            wouldTopAgent: would.topAgent,
            wouldTopScore: would.topScore,
            agrees: would.agentId === kept.agentId,
          }),
        )
        .catch((error: unknown) =>
          logger.warn('Semantic routing (shadow) failed', { error: String(error) }),
        );
      return kept;
    },
  };
}
