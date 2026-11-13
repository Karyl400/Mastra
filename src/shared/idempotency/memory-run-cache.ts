const RUN_GUARD_MAX_ENTRIES = 200;

interface Entry {
  readonly value: unknown;
  readonly expiresAt: number;
}

export interface MemoryRunCache {
  read(key: string, at: number): unknown;
  write(key: string, value: unknown, at: number, expiresAt: number): void;
}

function evictEntries(entries: Map<string, Entry>, at: number): void {
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= at) {
      entries.delete(key);
    }
  }
  for (const key of entries.keys()) {
    if (entries.size < RUN_GUARD_MAX_ENTRIES) {
      break;
    }
    entries.delete(key);
  }
}

export function makeMemoryRunCache(): MemoryRunCache {
  const entries = new Map<string, Entry>();
  return {
    read(key, at) {
      const entry = entries.get(key);
      if (entry && entry.expiresAt <= at) {
        entries.delete(key);
        return undefined;
      }
      return entry?.value;
    },
    write(key, value, at, expiresAt) {
      evictEntries(entries, at);
      entries.set(key, { value, expiresAt });
    },
  };
}
