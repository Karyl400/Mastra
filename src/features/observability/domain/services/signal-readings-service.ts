import type { RunFact } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading, SeriesPoint } from '../value-objects/signal';
import { histogram, judge, LATENCY_BOUNDS_MS, percentile } from './signal-stats';

const DAY = 86_400_000;

type Def = (id: string) => SignalDefinition;

export function within(at: number, now: number, days: number): boolean {
  return at >= now - days * DAY && at <= now;
}

function numbers(runs: readonly RunFact[], pick: (r: RunFact) => number | null): number[] {
  return runs.map(pick).filter((v): v is number => v !== null);
}

function dailySeries(
  runs: readonly RunFact[],
  now: number,
  compute: (dayRuns: readonly RunFact[]) => number | null,
): SeriesPoint[] {
  return Array.from({ length: 14 }, (_, i) => {
    const end = now - (13 - i) * DAY;
    const dayRuns = runs.filter((r) => r.at > end - DAY && r.at <= end);
    return {
      day: new Date(end).toISOString().slice(0, 10),
      value: compute(dayRuns),
      n: dayRuns.length,
    };
  });
}

function share(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part / total) * 1000) / 10;
}

function latencyReadings(
  runs: readonly RunFact[],
  runsAll: readonly RunFact[],
  now: number,
  def: Def,
): SignalReading[] {
  const durations = numbers(runs, (r) => r.durationMs);
  const p95 = percentile(durations, 95);
  const firsts = numbers(runs, (r) => r.firstSignalMs);
  const failures = runs.filter((r) => r.status !== 'success').length;
  return [
    {
      id: 'latency_e2e',
      state: judge(p95, durations.length, def('latency_e2e')),
      value: p95,
      n: durations.length,
      detail: { p50: percentile(durations, 50), p99: percentile(durations, 99) },
      histogram: histogram(durations, LATENCY_BOUNDS_MS),
      series: dailySeries(runsAll, now, (d) =>
        percentile(
          numbers(d, (r) => r.durationMs),
          95,
        ),
      ),
    },
    {
      id: 'latency_breakdown',
      state: judge(percentile(durations, 50), durations.length, def('latency_breakdown')),
      value: percentile(durations, 50),
      n: durations.length,
      detail: {
        queueMs: percentile(
          numbers(runs, (r) => r.queueMs),
          50,
        ),
        firstSignalMs: percentile(firsts, 50),
        modelMs: percentile(
          numbers(runs, (r) => r.modelMs),
          50,
        ),
        postMs: percentile(
          numbers(runs, (r) => r.postMs),
          50,
        ),
      },
    },
    {
      id: 'first_signal',
      state: judge(percentile(firsts, 95), firsts.length, def('first_signal')),
      value: percentile(firsts, 95),
      n: firsts.length,
    },
    {
      id: 'run_failure_rate',
      state: judge(share(failures, runs.length), runs.length, def('run_failure_rate')),
      value: share(failures, runs.length),
      n: runs.length,
      series: dailySeries(runsAll, now, (d) =>
        share(d.filter((r) => r.status !== 'success').length, d.length),
      ),
    },
  ];
}

export function serviceReadings(
  runsAll: readonly RunFact[],
  rateLimitedAt: readonly number[],
  now: number,
  def: Def,
): SignalReading[] {
  const runs = runsAll.filter((r) => within(r.at, now, 7));
  const served = runs.filter((r) => r.servedLink !== null);
  const known = served.filter((r) => r.servedLink !== 'unknown');
  const mistral = share(known.filter((r) => r.servedLink === 'mistral').length, known.length);
  const fallback = share(known.filter((r) => r.servedLink !== 'groq').length, known.length);
  const mixState =
    mistral !== null && mistral > 20 && known.length >= def('served_by_mix').minSample
      ? 'critical'
      : judge(fallback, known.length, def('served_by_mix'));
  const lastDay = runsAll.filter((r) => within(r.at, now, 1)).length;
  const limited = rateLimitedAt.filter((at) => within(at, now, 7)).length;
  return [
    ...latencyReadings(runs, runsAll, now, def),
    {
      id: 'throughput',
      state: lastDay === 0 ? 'no_data_yet' : 'ok',
      value: lastDay,
      n: lastDay,
      series: dailySeries(runsAll, now, (d) => d.length),
    },
    {
      id: 'served_by_mix',
      state: mixState,
      value: fallback,
      n: known.length,
      detail: {
        groq: share(known.filter((r) => r.servedLink === 'groq').length, known.length),
        google: share(known.filter((r) => r.servedLink === 'google').length, known.length),
        mistral,
      },
    },
    {
      id: 'saturation',
      state: judge(Math.round((limited / 7) * 10) / 10, limited, def('saturation')),
      value: Math.round((limited / 7) * 10) / 10,
      n: limited,
    },
    {
      id: 'served_by_unknown',
      state: judge(
        share(served.length - known.length, served.length),
        served.length,
        def('served_by_unknown'),
      ),
      value: share(served.length - known.length, served.length),
      n: served.length,
    },
  ];
}
