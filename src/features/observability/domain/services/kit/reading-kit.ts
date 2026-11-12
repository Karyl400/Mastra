import type { ObservabilityFacts } from '../../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../../value-objects/signal';
import { percentile } from './signal-stats';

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

export function percentileOf<T>(
  items: readonly T[],
  p: number,
  pick: (t: T) => number | null,
): number | null {
  return percentile(nums(items, pick), p);
}
