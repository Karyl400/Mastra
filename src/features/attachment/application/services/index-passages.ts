import { randomUUID } from 'node:crypto';

import type { ChunkIndexRepository } from '../../domain/ports/chunk-index.repository';
import type { TextEmbedder } from '../../domain/ports/text-embedder';
import { chunkDocument } from '../../domain/services/structured-chunks';

export const EMBED_BATCH = 16;

export interface PassageIndexDeps {
  readonly chunks: ChunkIndexRepository;
  readonly embedder: TextEmbedder;
}

export interface IndexableDocument {
  readonly id: string;
  readonly ownerSlackUserId: string;
  readonly conversationKey: string;
  readonly filename: string;
  readonly text: string;
  readonly expiresAt: Date;
}

export async function indexPassages(
  index: PassageIndexDeps,
  document: IndexableDocument,
): Promise<number> {
  const chunks = chunkDocument(document.filename, document.text);
  const vectors: number[][] = [];
  for (let start = 0; start < chunks.length; start += EMBED_BATCH) {
    const batch = chunks.slice(start, start + EMBED_BATCH);
    vectors.push(...(await index.embedder.embed(batch.map((chunk) => chunk.indexed))));
  }
  await index.chunks.saveAll(
    chunks.map((chunk, i) => ({
      id: randomUUID(),
      documentId: document.id,
      ownerSlackUserId: document.ownerSlackUserId,
      conversationKey: document.conversationKey,
      documentTitle: document.filename,
      section: chunk.section,
      ordinal: chunk.ordinal,
      text: chunk.text,
      indexed: chunk.indexed,
      embedding: vectors[i] ?? [],
      expiresAt: document.expiresAt,
    })),
  );
  return chunks.length;
}
