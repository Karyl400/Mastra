import type { ChunkIndexRepository, StoredChunk } from '../../domain/ports/chunk-index.repository';

export class InMemoryChunkIndexRepository implements ChunkIndexRepository {
  private chunks: StoredChunk[] = [];

  async saveAll(chunks: readonly StoredChunk[]): Promise<void> {
    this.chunks.push(...chunks);
  }

  async findByConversation(conversationKey: string, now: Date): Promise<StoredChunk[]> {
    return this.chunks.filter(
      (chunk) => chunk.conversationKey === conversationKey && chunk.expiresAt > now,
    );
  }

  async pruneExpired(now: Date): Promise<number> {
    return this.removeWhere((chunk) => chunk.expiresAt <= now);
  }

  async forgetOwner(ownerSlackUserId: string): Promise<number> {
    return this.removeWhere((chunk) => chunk.ownerSlackUserId === ownerSlackUserId);
  }

  private removeWhere(predicate: (chunk: StoredChunk) => boolean): number {
    const before = this.chunks.length;
    this.chunks = this.chunks.filter((chunk) => !predicate(chunk));
    return before - this.chunks.length;
  }
}
