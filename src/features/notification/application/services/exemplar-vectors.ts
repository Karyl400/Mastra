import type { RouteEmbedder } from '../../domain/ports/route-embedder.port';
import type { ExemplarVectors } from '../../domain/services/routing/hybrid-route';
import {
  ROUTING_EXEMPLARS,
  type RoutedAgentId,
} from '../../domain/services/routing/routing-exemplars';

const AGENTS = Object.keys(ROUTING_EXEMPLARS) as RoutedAgentId[];

export async function embedExemplars(embedder: RouteEmbedder): Promise<ExemplarVectors | null> {
  const texts = AGENTS.flatMap((agent) => ROUTING_EXEMPLARS[agent]);
  const vectors = await embedder.embed(texts);
  if (!vectors || vectors.length !== texts.length) {
    return null;
  }
  let offset = 0;
  const byAgent = {} as Record<RoutedAgentId, number[][]>;
  for (const agent of AGENTS) {
    const count = ROUTING_EXEMPLARS[agent].length;
    byAgent[agent] = vectors.slice(offset, offset + count);
    offset += count;
  }
  return byAgent;
}
