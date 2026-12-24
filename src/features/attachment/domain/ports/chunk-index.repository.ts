export interface StoredChunk {
  readonly id: string;
  readonly documentId: string;
  readonly ownerSlackUserId: string;
  readonly conversationKey: string;
  readonly documentTitle: string;
  readonly section: string;
  readonly ordinal: number;
  readonly text: string;
  readonly indexed: string;
  readonly embedding: readonly number[];
  readonly expiresAt: Date;
}

export interface ChunkIndexRepository {
  saveAll(chunks: readonly StoredChunk[]): Promise<void>;
  findByConversation(conversationKey: string, now: Date): Promise<StoredChunk[]>;
  pruneExpired(now: Date): Promise<number>;
  forgetOwner(ownerSlackUserId: string): Promise<number>;
}
