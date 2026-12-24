import type { AttachmentChunkRow } from '../../../../infrastructure/database/schema';
import type { StoredChunk } from '../../domain/ports/chunk-index.repository';

export function embeddingToBlob(embedding: readonly number[]): Buffer {
  return Buffer.from(new Float32Array(embedding).buffer);
}

export function blobToEmbedding(blob: Buffer | Uint8Array): number[] {
  const copy = new Uint8Array(blob);
  return Array.from(
    new Float32Array(copy.buffer, 0, copy.byteLength / Float32Array.BYTES_PER_ELEMENT),
  );
}

export function toStoredChunk(row: AttachmentChunkRow): StoredChunk {
  return { ...row, embedding: blobToEmbedding(row.embedding) };
}

export function toChunkRow(chunk: StoredChunk): AttachmentChunkRow {
  return { ...chunk, embedding: embeddingToBlob(chunk.embedding) };
}
