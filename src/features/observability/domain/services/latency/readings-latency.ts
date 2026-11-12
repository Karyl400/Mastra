import type { RunFact } from '../../ports/observability-facts.repository';
import { inWindow, nums, share, type Readings } from '../kit/reading-kit';
import { countBy } from '../kit/reading-series';
import { stage2Reading, judged } from '../kit/reading-verdicts';
import { percentile } from '../kit/signal-stats';

function p95By(runs: readonly RunFact[], key: (r: RunFact) => string | null) {
  const groups = Object.keys(countBy(runs, key));
  const breakdown = Object.fromEntries(
    groups.map((g) => [
      g,
      percentile(
        nums(
          runs.filter((r) => key(r) === g),
          (r) => r.durationMs,
        ),
        95,
      ),
    ]),
  );
  const values = Object.values(breakdown).filter((v): v is number => v !== null);
  return { breakdown, worst: values.length ? Math.max(...values) : null };
}

export const latencyReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const measured = nums(runs, (r) => r.durationMs).length;
  const byAgent = p95By(runs, (r) => r.agentId);
  const byLink = p95By(runs, (r) => r.servedLink);
  const s2 = runs.filter((r) => r.stage2 && r.modelMs !== null && r.toolSpans !== null);
  const toolMs = s2.reduce(
    (a, r) => a + (r.toolSpans ?? []).reduce((b, s) => b + s.durationMs, 0),
    0,
  );
  const modelMs = s2.reduce((a, r) => a + (r.modelMs ?? 0), 0);
  return [
    judged(def, 'latency_by_agent', byAgent.worst, measured, { breakdown: byAgent.breakdown }),
    judged(def, 'latency_by_link', byLink.worst, measured, { breakdown: byLink.breakdown }),
    stage2Reading(def, 'tool_time_share', share(toolMs, modelMs), s2.length, runs.length),
  ];
};
