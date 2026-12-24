import { LRUCache } from 'lru-cache';
import type { RequesterIdentity } from '../../../domain/services/context-preamble';
import type { DedupEntry, SlackEventsHandlerOptions } from '../handler-internals';

export function newRequesterNameCache(): LRUCache<string, RequesterIdentity> {
  return new LRUCache<string, RequesterIdentity>({
    max: 500,
    ttl: 12 * 60 * 60 * 1000,
    allowStale: false,
  });
}

export function newSeenEventsCache(
  options: SlackEventsHandlerOptions,
): LRUCache<string, DedupEntry> {
  return new LRUCache<string, DedupEntry>({
    max: options.dedupMax ?? 1000,
    ttl: options.dedupTtlMs ?? 10 * 60 * 1000,
  });
}
