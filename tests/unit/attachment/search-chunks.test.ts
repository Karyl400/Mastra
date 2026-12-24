import { describe, expect, it } from 'vitest';
import type { TextEmbedder } from '../../../src/features/attachment/domain/ports/text-embedder';
import type { StoredChunk } from '../../../src/features/attachment/domain/ports/chunk-index.repository';
import { rankLexically } from '../../../src/features/attachment/domain/services/lexical-rank';
import { cosineSimilarity } from '../../../src/features/attachment/domain/services/vector-math';
import { searchChunks } from '../../../src/features/attachment/application/services/search-chunks';
import { InMemoryChunkIndexRepository } from '../../../src/features/attachment/infrastructure/repositories/in-memory-chunk-index.repository';

const NOW = new Date('2026-12-24T10:00:00Z');
const LATER = new Date('2027-01-24T10:00:00Z');

function chunk(
  id: string,
  text: string,
  embedding: number[],
  over: Partial<StoredChunk> = {},
): StoredChunk {
  return {
    id,
    documentId: 'd1',
    ownerSlackUserId: 'U1',
    conversationKey: 'C1',
    documentTitle: 'Doc',
    section: 'S',
    ordinal: 0,
    text,
    indexed: `Doc > S\n${text}`,
    embedding,
    expiresAt: LATER,
    ...over,
  };
}

const embedder: TextEmbedder = { embed: async () => [[1, 0]] };

describe('briques de recherche', () => {
  it('cosine : 1 pour le même sens, 0 pour un vecteur nul', () => {
    expect(cosineSimilarity([1, 0], [2, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it('lexical : retrouve un sigle exact, sans accent ni casse', () => {
    expect(
      rankLexically('clause RGPD', ['congés payés', 'La clause rgpd stipule', 'autre'])[0],
    ).toBe(1);
    expect(rankLexically('zzz', ['a b', 'c d'])).toEqual([]);
  });
});

describe('searchChunks', () => {
  it('rattrape par les mots exacts ce que les vecteurs ratent', async () => {
    const repo = new InMemoryChunkIndexRepository();
    await repo.saveAll([
      chunk('v', 'texte sans rapport', [1, 0]),
      chunk('w', 'article 14 bis sur le préavis', [0, 1]),
    ]);
    const found = await searchChunks(
      { chunks: repo, embedder, now: () => NOW },
      'C1',
      'préavis article 14',
      2,
    );
    expect(found.map((c) => c.id).sort()).toEqual(['v', 'w']);
    expect(found[0]?.id === 'v' || found[0]?.id === 'w').toBe(true);
  });

  it('ne rend rien hors conversation et pour un passage expiré', async () => {
    const repo = new InMemoryChunkIndexRepository();
    await repo.saveAll([
      chunk('a', 'x', [1, 0], { conversationKey: 'C2' }),
      chunk('b', 'x', [1, 0], { expiresAt: new Date('2026-12-01') }),
    ]);
    expect(await searchChunks({ chunks: repo, embedder, now: () => NOW }, 'C1', 'x')).toEqual([]);
  });

  it('forgetOwner et pruneExpired comptent ce qu’ils suppriment', async () => {
    const repo = new InMemoryChunkIndexRepository();
    await repo.saveAll([
      chunk('a', 'x', [1], { expiresAt: new Date('2026-12-01') }),
      chunk('b', 'x', [1]),
    ]);
    expect(await repo.pruneExpired(NOW)).toBe(1);
    expect(await repo.forgetOwner('U1')).toBe(1);
    expect(await repo.forgetOwner('U1')).toBe(0);
  });
});
