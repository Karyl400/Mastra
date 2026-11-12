import type { SignalDefinition, SignalState } from '../../value-objects/signal';

export const LATENCY_BOUNDS_MS = [2000, 5000, 10000, 15000, 25000] as const;

export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))]!;
}

export function histogram(
  values: readonly number[],
  bounds: readonly number[],
): { le: number | null; count: number }[] {
  const buckets: { le: number | null; count: number }[] = [
    ...bounds.map((le) => ({ le, count: 0 })),
    { le: null, count: 0 },
  ];
  for (const value of values) {
    const index = bounds.findIndex((le) => value <= le);
    buckets[index === -1 ? bounds.length : index]!.count += 1;
  }
  return buckets;
}

function crosses(value: number, limit: number, direction: 'above' | 'below'): boolean {
  return direction === 'above' ? value > limit : value < limit;
}

export function judge(
  value: number | null,
  n: number,
  def: Pick<SignalDefinition, 'minSample' | 'thresholds'>,
): SignalState {
  if (value === null) {
    return 'no_data_yet';
  }
  if (n < def.minSample) {
    return 'insufficient_sample';
  }
  const t = def.thresholds;
  if (!t) {
    return 'ok';
  }
  if (t.critical !== undefined && crosses(value, t.critical, t.direction)) {
    return 'critical';
  }
  return crosses(value, t.warn, t.direction) ? 'warn' : 'ok';
}
