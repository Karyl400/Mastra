import type {
  CachedAnswer,
  SemanticCacheRepository,
} from '../../domain/ports/semantic-cache.repository';

export class InMemorySemanticCacheRepository implements SemanticCacheRepository {
  private entries: CachedAnswer[] = [];

  async save(entry: CachedAnswer): Promise<void> {
    this.entries.push(entry);
  }

  async findByScope(scope: string, now: Date): Promise<CachedAnswer[]> {
    return this.entries.filter((entry) => entry.scope === scope && entry.expiresAt > now);
  }

  async recordHit(id: string): Promise<void> {
    this.entries = this.entries.map((entry) =>
      entry.id === id ? { ...entry, hits: entry.hits + 1 } : entry,
    );
  }

  async pruneExpired(now: Date): Promise<number> {
    const before = this.entries.length;
    this.entries = this.entries.filter((entry) => entry.expiresAt > now);
    return before - this.entries.length;
  }
}
