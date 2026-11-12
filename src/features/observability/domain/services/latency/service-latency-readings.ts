import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { nums, percentileOf, share, type Def } from '../kit/reading-kit';
import { dailySeries } from '../kit/reading-series';
import { judged } from '../kit/reading-verdicts';
import { histogram, LATENCY_BOUNDS_MS, percentile } from '../kit/signal-stats';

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
    series: dailySeries(runsAll, now, (d) => percentileOf(d, 95, (r) => r.durationMs)),
  });
}

function breakdownReading(runs: readonly RunFact[], def: Def): SignalReading {
  const durations = nums(runs, (r) => r.durationMs);
  return judged(def, 'latency_breakdown', percentile(durations, 50), durations.length, {
    detail: {
      queueMs: percentileOf(runs, 50, (r) => r.queueMs),
      firstSignalMs: percentileOf(runs, 50, (r) => r.firstSignalMs),
      modelMs: percentileOf(runs, 50, (r) => r.modelMs),
      postMs: percentileOf(runs, 50, (r) => r.postMs),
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
