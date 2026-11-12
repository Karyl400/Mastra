import type { SeriesPoint } from '../../value-objects/signal';
import { DAY } from './reading-kit';

export function countBy<T>(
  items: readonly T[],
  key: (t: T) => string | null,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    if (k !== null) {
      counts[k] = (counts[k] ?? 0) + 1;
    }
  }
  return counts;
}

export function dailySeries<T extends { at: number }>(
  items: readonly T[],
  now: number,
  compute: (day: readonly T[]) => number | null,
): SeriesPoint[] {
  return Array.from({ length: 14 }, (_, i) => {
    const end = now - (13 - i) * DAY;
    const dayItems = items.filter((r) => r.at > end - DAY && r.at <= end);
    return {
      day: new Date(end).toISOString().slice(0, 10),
      value: compute(dayItems),
      n: dayItems.length,
    };
  });
}
