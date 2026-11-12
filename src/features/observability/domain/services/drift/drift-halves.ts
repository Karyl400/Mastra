import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalState } from '../../value-objects/signal';
import { DAY, nums, type Def } from '../kit/reading-kit';
import { judge } from '../kit/signal-stats';

export interface Halves {
  readonly current: RunFact[];
  readonly previous: RunFact[];
  readonly early: RunFact[];
  readonly late: RunFact[];
}
export type Pick = (r: RunFact) => number | null;
export type Compare = (a: readonly RunFact[], b: readonly RunFact[]) => number | null;

function slice(runs: readonly RunFact[], now: number, fromDays: number, toDays: number): RunFact[] {
  return runs.filter((r) => r.at > now - fromDays * DAY && r.at <= now - toDays * DAY);
}

export function halvesOf(runs: readonly RunFact[], now: number): Halves {
  return {
    current: slice(runs, now, 7, 0),
    previous: slice(runs, now, 14, 7),
    early: slice(runs, now, 7, 3.5),
    late: slice(runs, now, 3.5, 0),
  };
}

function measured(runs: readonly RunFact[], pick: Pick | null): number {
  return pick ? nums(runs, pick).length : runs.length;
}

export function sampleSize(halves: Halves, pick: Pick | null): number {
  return Math.min(measured(halves.current, pick), measured(halves.previous, pick));
}

export function stateOf(
  def: Def,
  id: string,
  value: number | null,
  halves: Halves,
  pick: Pick | null,
): SignalState {
  const n = sampleSize(halves, pick);
  if (halves.current.length + halves.previous.length === 0) {
    return 'no_data_yet';
  }
  return n < def(id).minSample ? 'insufficient_sample' : judge(value, n, def(id));
}
