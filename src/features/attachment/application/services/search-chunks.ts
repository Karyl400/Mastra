import type { ChunkIndexRepository, StoredChunk } from '../../domain/ports/chunk-index.repository';
import type { TextEmbedder } from '../../domain/ports/text-embedder';
import { rankLexically } from '../../domain/services/lexical-rank';
import { fuseRankings } from '../../domain/services/rank-fusion';
import { cosineSimilarity } from '../../domain/services/vector-math';

export const SEARCH_LIMIT = 4;
const CANDIDATES = 20;

export interface SearchDeps {
  readonly chunks: ChunkIndexRepository;
  readonly embedder: TextEmbedder;
  readonly now: () => Date;
}

function vectorRanking(query: readonly number[], chunks: readonly StoredChunk[]): string[] {
  return chunks
    .map((chunk) => ({ id: chunk.id, score: cosineSimilarity(query, chunk.embedding) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, CANDIDATES)
    .map(({ id }) => id);
}

export async function searchChunks(
  deps: SearchDeps,
  conversationKey: string,
  query: string,
  limit: number = SEARCH_LIMIT,
): Promise<StoredChunk[]> {
  const chunks = await deps.chunks.findByConversation(conversationKey, deps.now());
  if (chunks.length === 0) {
    return [];
  }
  const [queryVector] = await deps.embedder.embed([query]);
  const lexical = rankLexically(
    query,
    chunks.map((chunk) => chunk.indexed),
  )
    .slice(0, CANDIDATES)
    .map((index) => chunks[index]!.id);
  const fused = fuseRankings([vectorRanking(queryVector ?? [], chunks), lexical], limit);
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  return fused.map(({ id }) => byId.get(id)!);
}
