import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading, SignalState } from '../../value-objects/signal';
import { jensenShannon, ksStatistic } from './drift';
import { countBy, DAY, nums, type Def, type Readings } from '../kit/reading-kit';
import { judge, percentile } from '../kit/signal-stats';

interface Halves {
  readonly current: RunFact[];
  readonly previous: RunFact[];
  readonly early: RunFact[];
  readonly late: RunFact[];
}
type Pick = (r: RunFact) => number | null;
type Compare = (a: readonly RunFact[], b: readonly RunFact[]) => number | null;

function slice(runs: readonly RunFact[], now: number, fromDays: number, toDays: number): RunFact[] {
  return runs.filter((r) => r.at > now - fromDays * DAY && r.at <= now - toDays * DAY);
}

function sampleSize(halves: Halves, pick: Pick | null): number {
  const count = (runs: readonly RunFact[]) => (pick ? nums(runs, pick).length : runs.length);
  return Math.min(count(halves.current), count(halves.previous));
}

function stateOf(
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

function persists(def: Def, id: string, compare: Compare, halves: Halves): boolean {
  const warn = def(id).thresholds?.warn ?? Infinity;
  return [halves.early, halves.late].every((half) => {
    const v = compare(half, halves.previous);
    return v !== null && v > warn;
  });
}

function driftReading(
  def: Def,
  id: string,
  compare: Compare,
  halves: Halves,
  effect: Record<string, number | null>,
  pick: Pick | null,
): SignalReading {
  const value = compare(halves.current, halves.previous);
  const state = stateOf(def, id, value, halves, pick);
  const flagged = state === 'warn' || state === 'critical';
  const lasting = !flagged || persists(def, id, compare, halves);
  return {
    id,
    state: lasting ? state : 'ok',
    value,
    n: sampleSize(halves, pick),
    detail: { ...effect, persistent: lasting ? 'oui' : 'non' },
  };
}

function medianShift(halves: Halves, pick: (r: RunFact) => number | null): number | null {
  const a = percentile(nums(halves.current, pick), 50);
  const b = percentile(nums(halves.previous, pick), 50);
  return a === null || b === null ? null : a - b;
}

export const driftReadings: Readings = (facts, ctx, def) => {
  const halves: Halves = {
    current: slice(facts.runs, ctx.now, 7, 0),
    previous: slice(facts.runs, ctx.now, 14, 7),
    early: slice(facts.runs, ctx.now, 7, 3.5),
    late: slice(facts.runs, ctx.now, 3.5, 0),
  };
  const duration = (r: RunFact) => r.durationMs;
  const tokens = (r: RunFact) => r.inputTokens;
  const ks =
    (pick: (r: RunFact) => number | null): Compare =>
    (a, b) =>
      ksStatistic(nums(a, pick), nums(b, pick));
  const mix: Compare = (a, b) =>
    jensenShannon(
      countBy(a, (r) => r.agentId),
      countBy(b, (r) => r.agentId),
    );
  return [
    driftReading(def, 'drift_agent_mix', mix, halves, {}, null),
    driftReading(
      def,
      'drift_latency',
      ks(duration),
      halves,
      {
        medianShiftMs: medianShift(halves, duration),
      },
      duration,
    ),
    driftReading(
      def,
      'drift_tokens',
      ks(tokens),
      halves,
      {
        medianShiftTokens: medianShift(halves, tokens),
      },
      tokens,
    ),
  ];
};
