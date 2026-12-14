import type { RequestScope } from '../ports/request-scope';

export const LOOP_COUNTS_KEY = 'toolLoopCounts';

type Counts = Map<string, number>;

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const pairs = entries.map(([key, item]) => key + ':' + canonical(item));
    return '{' + pairs.join(',') + '}';
  }
  return JSON.stringify(value) ?? 'undefined';
}

function countsOf(request: RequestScope): Counts {
  const existing = request.get(LOOP_COUNTS_KEY);
  if (existing instanceof Map) {
    return existing as Counts;
  }
  const fresh: Counts = new Map();
  request.set(LOOP_COUNTS_KEY, fresh);
  return fresh;
}

export function noteCall(request: RequestScope, toolId: string, input: unknown): number {
  const counts = countsOf(request);
  const key = `${toolId}|${canonical(input)}`;
  const seen = (counts.get(key) ?? 0) + 1;
  counts.set(key, seen);
  return seen;
}
