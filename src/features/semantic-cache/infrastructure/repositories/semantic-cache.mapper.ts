import type { SemanticCacheRow } from '../../../../infrastructure/database/schema';
import type { CachedAnswer } from '../../domain/ports/semantic-cache.repository';

export function embeddingToBlob(embedding: readonly number[]): Buffer {
  return Buffer.from(new Float32Array(embedding).buffer);
}

export function blobToEmbedding(blob: Buffer | Uint8Array): number[] {
  const copy = new Uint8Array(blob);
  return Array.from(
    new Float32Array(copy.buffer, 0, copy.byteLength / Float32Array.BYTES_PER_ELEMENT),
  );
}

export function toCachedAnswer(row: SemanticCacheRow): CachedAnswer {
  return { ...row, embedding: blobToEmbedding(row.embedding) };
}

export function toCacheRow(entry: CachedAnswer): SemanticCacheRow {
  return { ...entry, embedding: embeddingToBlob(entry.embedding) };
}
