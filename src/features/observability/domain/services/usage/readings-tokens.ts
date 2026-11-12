import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import {
  inWindow,
  nums,
  percentileOf,
  share,
  within,
  type Def,
  type Readings,
} from '../kit/reading-kit';
import { disclosable } from '../kit/privacy-floor';
import { dailySeries } from '../kit/reading-series';
import { stage2Reading, judged } from '../kit/reading-verdicts';
import { equivalentCostUsd, savedTokens, GROQ_DAILY_TOKEN_QUOTA } from '../kit/run-costs';
import { percentile } from '../kit/signal-stats';

function tokensPerTurnReading(
  runs: readonly RunFact[],
  runsAll: readonly RunFact[],
  now: number,
  def: Def,
): SignalReading {
  const inputs = nums(runs, (r) => r.inputTokens);
  const outputs = nums(runs, (r) => r.outputTokens);
  return judged(def, 'tokens_per_turn', percentile(inputs, 95), inputs.length, {
    detail: {
      inputP50: percentile(inputs, 50),
      outputP50: percentile(outputs, 50),
      outputP95: percentile(outputs, 95),
    },
    series: dailySeries(runsAll, now, (d) => percentileOf(d, 95, (r) => r.inputTokens)),
  });
}

function quotaReading(runsAll: readonly RunFact[], now: number, def: Def): SignalReading {
  const lastDayGroq = runsAll.filter((r) => within(r.at, now, 1) && r.servedLink === 'groq');
  const used = lastDayGroq.reduce((a, r) => a + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0);
  const { tokens: quota, asOf } = GROQ_DAILY_TOKEN_QUOTA;
  return judged(def, 'tokens_per_day_vs_quota', share(used, quota), 1, {
    detail: { used, quota, asOf },
  });
}

function costReading(runs: readonly RunFact[], days: number, def: Def): SignalReading {
  const cost = equivalentCostUsd(runs);
  const perDay = cost === null ? null : Math.round((cost / days) * 10_000) / 10_000;
  return judged(def, 'equivalent_cost', perDay, runs.length, { detail: { totalUsd: cost } });
}

function cacheShareReading(runs: readonly RunFact[], def: Def): SignalReading {
  const cached = runs.filter((r) => r.stage2 && r.cachedInputTokens !== null && r.inputTokens);
  const hits = cached.reduce((a, r) => a + (r.cachedInputTokens ?? 0), 0);
  const input = cached.reduce((a, r) => a + (r.inputTokens ?? 0), 0);
  return stage2Reading(def, 'cache_share', share(hits, input), cached.length, runs.length);
}

export const tokenReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const steps = nums(runs, (r) => r.steps);
  const shortCircuits = disclosable(inWindow(facts.shortCircuits, ctx)).length;
  return [
    tokensPerTurnReading(runs, facts.runs, ctx.now, def),
    quotaReading(facts.runs, ctx.now, def),
    judged(def, 'steps_per_turn', percentile(steps, 95), steps.length),
    costReading(runs, ctx.days, def),
    cacheShareReading(runs, def),
    judged(def, 'saved_tokens', savedTokens(shortCircuits, runs), shortCircuits),
  ];
};
