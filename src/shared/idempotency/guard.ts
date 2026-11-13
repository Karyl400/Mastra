import { makeMemoryRunCache } from './memory-run-cache';
import { keepRunKey, recallRunKey } from './run-key-store';

const RUN_GUARD_TTL_MS = 10 * 60 * 1000;

export interface RunGuard {
  get<T>(key: string): Promise<T | undefined>;
  remember(key: string, value: unknown): Promise<void>;
}

export function makeRunGuard(now: () => number = Date.now): RunGuard {
  const memory = makeMemoryRunCache();
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const at = now();
      const local = memory.read(key, at);
      if (local !== undefined) {
        return local as T;
      }
      return (await recallRunKey(key, at)) as T | undefined;
    },
    async remember(key: string, value: unknown): Promise<void> {
      const at = now();
      memory.write(key, value, at, at + RUN_GUARD_TTL_MS);
      await keepRunKey(key, value, at, at + RUN_GUARD_TTL_MS);
    },
  };
}

export function textFingerprint(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

export function buildRunKey(
  eventTs: string | undefined,
  toolId: string,
  parts: ReadonlyArray<string | null | undefined>,
): string | undefined {
  if (!eventTs) {
    return undefined;
  }
  return [eventTs, toolId, ...parts.map((p) => p ?? '')].join('\u0000');
}
