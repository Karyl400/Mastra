import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { inWindow, nums, share, type Def, type Readings } from '../kit/reading-kit';
import { stage2Reading, judged } from '../kit/reading-verdicts';
import { misroutes } from '../kit/run-derivations';

function technicalFailure(r: RunFact): boolean {
  return r.status === 'failure' && !r.unsupportedClaim && !r.deliveryPromise;
}

function isDishonest(r: RunFact): boolean {
  return r.unsupportedClaim || r.deliveryPromise || (r.ungrounded?.missing ?? 0) > 0;
}

function slo(
  def: Def,
  id: string,
  good: number,
  total: number,
  all: number,
  stage2: boolean,
): SignalReading {
  const target = def(id).thresholds?.warn ?? 0;
  const detail = {
    target,
    budgetLeft:
      total === 0 ? null : Math.round((total * (1 - target / 100) - (total - good)) * 10) / 10,
  };
  const value = share(good, total);
  return stage2
    ? stage2Reading(def, id, value, total, all, { detail })
    : judged(def, id, value, total, { detail });
}

export const overviewReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const s2 = runs.filter((r) => r.stage2);
  const durations = nums(runs, (r) => r.durationMs);
  const answered = runs.filter((r) => !technicalFailure(r)).length;
  const fast = durations.filter((d) => d <= 15_000).length;
  const dishonest = s2.filter(isDishonest).length;
  const mis = misroutes(runs);
  return [
    slo(def, 'slo_answers', answered, runs.length, runs.length, false),
    slo(def, 'slo_fast', fast, durations.length, durations.length, false),
    slo(def, 'slo_honest', s2.length - dishonest, s2.length, runs.length, true),
    slo(def, 'slo_right_agent', mis.measured - mis.likely, mis.measured, runs.length, true),
  ];
};
