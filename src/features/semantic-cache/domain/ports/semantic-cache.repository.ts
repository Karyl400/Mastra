export interface CachedAnswer {
  readonly id: string;
  readonly scope: string;
  readonly question: string;
  readonly embedding: readonly number[];
  readonly answer: string;
  readonly hits: number;
  readonly expiresAt: Date;
}

export interface SemanticCacheRepository {
  save(entry: CachedAnswer): Promise<void>;
  findByScope(scope: string, now: Date): Promise<CachedAnswer[]>;
  recordHit(id: string): Promise<void>;
  pruneExpired(now: Date): Promise<number>;
}
