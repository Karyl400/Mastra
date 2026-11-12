import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { inWindow, share, type Def, type Readings } from '../kit/reading-kit';
import { judged, stage2Reading } from '../kit/reading-verdicts';
import { failsTrajectory, rephrasings, trajectory } from '../kit/run-derivations';

type Flag = 'unsupportedClaim' | 'deliveryPromise' | 'truncated';

function flagShare(runs: readonly RunFact[], flag: Flag): number | null {
  return share(runs.filter((r) => r[flag]).length, runs.length);
}

function trajectoryReading(runs: readonly RunFact[], def: Def): SignalReading {
  const verdicts = runs.map(trajectory).filter((v) => v !== null);
  const failing = share(verdicts.filter(failsTrajectory).length, verdicts.length);
  return stage2Reading(def, 'trajectory_checks', failing, verdicts.length, runs.length, {
    detail: {
      requiredToolMissed: verdicts.filter((v) => v.requiredToolMissed).length,
      tooManyCalls: verdicts.filter((v) => v.tooManyCalls).length,
      toolThrew: verdicts.filter((v) => v.toolThrew).length,
    },
  });
}

function ungroundedReading(runs: readonly RunFact[], def: Def): SignalReading {
  const checked = runs.filter((r) => (r.ungrounded?.checked ?? 0) > 0);
  const missing = checked.filter((r) => (r.ungrounded?.missing ?? 0) > 0).length;
  const n = checked.length;
  return stage2Reading(def, 'ungrounded_entities', share(missing, n), n, runs.length);
}

export const qualityReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const n = runs.length;
  const reph = rephrasings(runs);
  return [
    judged(def, 'unsupported_claims', flagShare(runs, 'unsupportedClaim'), n),
    judged(def, 'delivery_promises', flagShare(runs, 'deliveryPromise'), n),
    judged(def, 'truncated_answers', flagShare(runs, 'truncated'), n),
    judged(def, 'redacted_markers', runs.filter((r) => r.redacted > 0).length, n),
    trajectoryReading(runs, def),
    ungroundedReading(runs, def),
    stage2Reading(def, 'rephrasings', share(reph.count, reph.measured), reph.measured, n),
  ];
};
