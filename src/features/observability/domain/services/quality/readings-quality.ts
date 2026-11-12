import { inWindow, judged, share, stage2Reading, type Readings } from '../kit/reading-kit';
import { failsTrajectory, rephrasings, trajectory } from '../kit/run-derivations';

export const qualityReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const n = runs.length;
  const verdicts = runs.map(trajectory).filter((v) => v !== null);
  const checked = runs.filter((r) => (r.ungrounded?.checked ?? 0) > 0);
  const reph = rephrasings(runs);
  return [
    judged(def, 'unsupported_claims', share(runs.filter((r) => r.unsupportedClaim).length, n), n),
    judged(def, 'delivery_promises', share(runs.filter((r) => r.deliveryPromise).length, n), n),
    judged(def, 'truncated_answers', share(runs.filter((r) => r.truncated).length, n), n),
    judged(def, 'redacted_markers', runs.filter((r) => r.redacted > 0).length, n),
    stage2Reading(
      def,
      'trajectory_checks',
      share(verdicts.filter(failsTrajectory).length, verdicts.length),
      verdicts.length,
      n,
      {
        detail: {
          requiredToolMissed: verdicts.filter((v) => v.requiredToolMissed).length,
          tooManyCalls: verdicts.filter((v) => v.tooManyCalls).length,
          toolThrew: verdicts.filter((v) => v.toolThrew).length,
        },
      },
    ),
    stage2Reading(
      def,
      'ungrounded_entities',
      share(checked.filter((r) => (r.ungrounded?.missing ?? 0) > 0).length, checked.length),
      checked.length,
      n,
    ),
    stage2Reading(def, 'rephrasings', share(reph.count, reph.measured), reph.measured, n),
  ];
};
