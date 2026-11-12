import type { ObservabilityFacts } from '../../ports/observability-facts.repository';
import type { SeriesPoint, SignalDefinition, SignalReading } from '../../value-objects/signal';
import { judge } from './signal-stats';
import { PRIVATE_KINDS } from '../../../../../shared/private-kinds';

export const DAY = 86_400_000;

export interface ReadingContext {
  readonly now: number;
  readonly days: number;
  readonly deploymentCommit: string | null;
}

export type Def = (id: string) => SignalDefinition;

export type Readings = (
  facts: ObservabilityFacts,
  ctx: ReadingContext,
  def: Def,
) => SignalReading[];

export function within(at: number, now: number, days: number): boolean {
  return at >= now - days * DAY && at <= now;
}

export function inWindow<T extends { at: number }>(items: readonly T[], ctx: ReadingContext): T[] {
  return items.filter((item) => within(item.at, ctx.now, ctx.days));
}

export function share(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part / total) * 1000) / 10;
}

export function nums<T>(items: readonly T[], pick: (t: T) => number | null): number[] {
  return items.map(pick).filter((v): v is number => v !== null);
}

export function judged(
  def: Def,
  id: string,
  value: number | null,
  n: number,
  extra: Partial<SignalReading> = {},
): SignalReading {
  return { id, state: judge(value, n, def(id)), value, n, ...extra };
}

export function stage2Reading(
  def: Def,
  id: string,
  value: number | null,
  measured: number,
  all: number,
  extra: Partial<SignalReading> = {},
): SignalReading {
  if (measured === 0 && all > 0) {
    return { id, state: 'not_measured', value: null, n: 0, ...extra };
  }
  return judged(def, id, value, measured, extra);
}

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

export const PRIVACY_FLOOR = 3;

export function maskedKinds<T extends { kind: string }>(items: readonly T[]): ReadonlySet<string> {
  const counts = countBy(items, (i) => i.kind);
  return new Set(
    Object.entries(counts)
      .filter(([k, v]) => PRIVATE_KINDS.has(k) && v < PRIVACY_FLOOR)
      .map(([k]) => k),
  );
}

export function disclosable<T extends { kind: string }>(items: readonly T[]): T[] {
  const hidden = maskedKinds(items);
  return items.filter((i) => !hidden.has(i.kind));
}
