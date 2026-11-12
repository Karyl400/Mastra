import {
  dailySeries,
  disclosable,
  inWindow,
  judged,
  nums,
  share,
  stage2Reading,
  within,
  type Readings,
} from '../kit/reading-kit';
import { equivalentCostUsd, GROQ_DAILY_TOKEN_QUOTA, savedTokens } from '../kit/run-derivations';
import { percentile } from '../kit/signal-stats';

export const tokenReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const inputs = nums(runs, (r) => r.inputTokens);
  const outputs = nums(runs, (r) => r.outputTokens);
  const steps = nums(runs, (r) => r.steps);
  const lastDayGroq = facts.runs.filter((r) => within(r.at, ctx.now, 1) && r.servedLink === 'groq');
  const groqTokens = lastDayGroq.reduce(
    (a, r) => a + (r.inputTokens ?? 0) + (r.outputTokens ?? 0),
    0,
  );
  const cached = runs.filter((r) => r.stage2 && r.cachedInputTokens !== null && r.inputTokens);
  const cost = equivalentCostUsd(runs);
  const shortCircuits = disclosable(inWindow(facts.shortCircuits, ctx)).length;
  return [
    judged(def, 'tokens_per_turn', percentile(inputs, 95), inputs.length, {
      detail: {
        inputP50: percentile(inputs, 50),
        outputP50: percentile(outputs, 50),
        outputP95: percentile(outputs, 95),
      },
      series: dailySeries(facts.runs, ctx.now, (d) =>
        percentile(
          nums(d, (r) => r.inputTokens),
          95,
        ),
      ),
    }),
    judged(def, 'tokens_per_day_vs_quota', share(groqTokens, GROQ_DAILY_TOKEN_QUOTA.tokens), 1, {
      detail: {
        used: groqTokens,
        quota: GROQ_DAILY_TOKEN_QUOTA.tokens,
        asOf: GROQ_DAILY_TOKEN_QUOTA.asOf,
      },
    }),
    judged(def, 'steps_per_turn', percentile(steps, 95), steps.length),
    judged(
      def,
      'equivalent_cost',
      cost === null ? null : Math.round((cost / ctx.days) * 10_000) / 10_000,
      runs.length,
      { detail: { totalUsd: cost } },
    ),
    stage2Reading(
      def,
      'cache_share',
      share(
        cached.reduce((a, r) => a + (r.cachedInputTokens ?? 0), 0),
        cached.reduce((a, r) => a + (r.inputTokens ?? 0), 0),
      ),
      cached.length,
      runs.length,
    ),
    judged(def, 'saved_tokens', savedTokens(shortCircuits, runs), shortCircuits),
  ];
};
