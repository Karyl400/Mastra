import { DrizzleChunkIndexRepository } from '../features/attachment/infrastructure/repositories/drizzle-chunk-index.repository';
import { LocalTextEmbedder } from '../features/attachment/infrastructure/services/local-text-embedder';

export const documentEmbeddingsOn = (): boolean => process.env.DOCUMENT_EMBEDDINGS === 'on';

const passageEmbedder = new LocalTextEmbedder();

export function passageSearchDeps() {
  return documentEmbeddingsOn()
    ? {
        chunks: new DrizzleChunkIndexRepository(),
        embedder: passageEmbedder.asQueryEmbedder(),
        now: () => new Date(),
      }
    : undefined;
}

export function passageIndexDeps() {
  return documentEmbeddingsOn()
    ? { chunks: new DrizzleChunkIndexRepository(), embedder: passageEmbedder }
    : undefined;
}

export function passageStoreForErasure() {
  return documentEmbeddingsOn() ? new DrizzleChunkIndexRepository() : null;
}
