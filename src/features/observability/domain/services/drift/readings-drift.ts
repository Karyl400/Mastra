import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { nums, type Def, type Readings } from '../kit/reading-kit';
import { countBy } from '../kit/reading-series';
import { jensenShannon, ksStatistic } from './drift';
import { halvesOf, type Compare, type Halves, type Pick } from './drift-halves';
import { driftReading, medianShift } from './drift-reading';

function ksOn(pick: Pick): Compare {
  return (a, b) => ksStatistic(nums(a, pick), nums(b, pick));
}

function agentMix(a: readonly RunFact[], b: readonly RunFact[]): number | null {
  return jensenShannon(
    countBy(a, (r) => r.agentId),
    countBy(b, (r) => r.agentId),
  );
}

function measuredDrift(
  def: Def,
  halves: Halves,
  id: string,
  effect: string,
  pick: Pick,
): SignalReading {
  return driftReading(def, id, ksOn(pick), halves, { [effect]: medianShift(halves, pick) }, pick);
}

export const driftReadings: Readings = (facts, ctx, def) => {
  const halves = halvesOf(facts.runs, ctx.now);
  return [
    driftReading(def, 'drift_agent_mix', agentMix, halves, {}, null),
    measuredDrift(def, halves, 'drift_latency', 'medianShiftMs', (r) => r.durationMs),
    measuredDrift(def, halves, 'drift_tokens', 'medianShiftTokens', (r) => r.inputTokens),
  ];
};
