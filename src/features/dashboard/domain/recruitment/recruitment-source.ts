import type { MetricSource } from '../value-objects/metric';

export const derived = (from: readonly string[], caveat?: string): MetricSource => ({
  derived: true,
  from,
  ...(caveat ? { caveat } : {}),
});

export const absent = (
  gap: 'no_mechanism' | 'not_persisted',
  because: string,
  wouldTake: string,
): MetricSource => ({ derived: false, gap, because, wouldTake });
