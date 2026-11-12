import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { inWindow, share, within, type Def, type Readings } from '../kit/reading-kit';
import { dailySeries } from '../kit/reading-series';
import { judged } from '../kit/reading-verdicts';
import { judge } from '../kit/signal-stats';
import { latencyReadings } from './service-latency-readings';

function linkShare(known: readonly RunFact[], link: string): number | null {
  return share(known.filter((r) => r.servedLink === link).length, known.length);
}

function servedMixReading(known: readonly RunFact[], def: Def): SignalReading {
  const mistral = linkShare(known, 'mistral');
  const fallback = share(known.filter((r) => r.servedLink !== 'groq').length, known.length);
  const state =
    mistral !== null && mistral > 20 && known.length >= def('served_by_mix').minSample
      ? 'critical'
      : judge(fallback, known.length, def('served_by_mix'));
  return {
    id: 'served_by_mix',
    state,
    value: fallback,
    n: known.length,
    detail: { groq: linkShare(known, 'groq'), google: linkShare(known, 'google'), mistral },
  };
}

function throughputReading(runsAll: readonly RunFact[], now: number): SignalReading {
  const lastDay = runsAll.filter((r) => within(r.at, now, 1)).length;
  return {
    id: 'throughput',
    state: lastDay === 0 ? 'no_data_yet' : 'ok',
    value: lastDay,
    n: lastDay,
    series: dailySeries(runsAll, now, (d) => d.length),
  };
}

export const serviceReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const served = runs.filter((r) => r.servedLink !== null);
  const known = served.filter((r) => r.servedLink !== 'unknown');
  const limited = inWindow(facts.rateLimited, ctx).length;
  const perDay = Math.round((limited / ctx.days) * 10) / 10;
  const unknownShare = share(served.length - known.length, served.length);
  return [
    ...latencyReadings(runs, facts.runs, ctx.now, def),
    throughputReading(facts.runs, ctx.now),
    servedMixReading(known, def),
    judged(def, 'saturation', perDay, limited),
    judged(def, 'served_by_unknown', unknownShare, served.length),
  ];
};
