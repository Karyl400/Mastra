import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { dailySeries, judged, nums, share, type Def } from '../kit/reading-kit';
import { histogram, LATENCY_BOUNDS_MS, percentile } from '../kit/signal-stats';

type Measure = (run: RunFact) => number | null;

function percentileOf(runs: readonly RunFact[], measure: Measure, p: number): number | null {
  return percentile(nums(runs, measure), p);
}

function e2eReading(
  runs: readonly RunFact[],
  runsAll: readonly RunFact[],
  now: number,
  def: Def,
): SignalReading {
  const durations = nums(runs, (r) => r.durationMs);
  return judged(def, 'latency_e2e', percentile(durations, 95), durations.length, {
    detail: { p50: percentile(durations, 50), p99: percentile(durations, 99) },
    histogram: histogram(durations, LATENCY_BOUNDS_MS),
    series: dailySeries(runsAll, now, (d) => percentileOf(d, (r) => r.durationMs, 95)),
  });
}

function breakdownReading(runs: readonly RunFact[], def: Def): SignalReading {
  const durations = nums(runs, (r) => r.durationMs);
  return judged(def, 'latency_breakdown', percentile(durations, 50), durations.length, {
    detail: {
      queueMs: percentileOf(runs, (r) => r.queueMs, 50),
      firstSignalMs: percentileOf(runs, (r) => r.firstSignalMs, 50),
      modelMs: percentileOf(runs, (r) => r.modelMs, 50),
      postMs: percentileOf(runs, (r) => r.postMs, 50),
    },
  });
}

function failureRateReading(
  runs: readonly RunFact[],
  runsAll: readonly RunFact[],
  now: number,
  def: Def,
): SignalReading {
  const failed = runs.filter((r) => r.status !== 'success').length;
  return judged(def, 'run_failure_rate', share(failed, runs.length), runs.length, {
    series: dailySeries(runsAll, now, (d) =>
      share(d.filter((r) => r.status !== 'success').length, d.length),
    ),
  });
}

export function latencyReadings(
  runs: readonly RunFact[],
  runsAll: readonly RunFact[],
  now: number,
  def: Def,
): SignalReading[] {
  const firsts = nums(runs, (r) => r.firstSignalMs);
  return [
    e2eReading(runs, runsAll, now, def),
    breakdownReading(runs, def),
    judged(def, 'first_signal', percentile(firsts, 95), firsts.length),
    failureRateReading(runs, runsAll, now, def),
  ];
}
