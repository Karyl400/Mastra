import type { RunFact } from '../../ports/observability-facts.repository';
import { percentile } from './signal-stats';

export const PRICES_USD_PER_MTOK = {
  groq: { input: 0.15, output: 0.6, asOf: '2026-11-09' },
  google: { input: 0.75, output: 3.75, asOf: '2026-11-09' },
  mistral: { input: 0.1, output: 0.1, asOf: '2026-11-09' },
} as const;

export const GROQ_DAILY_TOKEN_QUOTA = { tokens: 200_000, asOf: '2026-11-09' } as const;

export function savedTokens(shortCircuits: number, runs: readonly RunFact[]): number | null {
  const median = percentile(
    runs
      .filter((r) => r.agentId === 'onboardingOrchestrator')
      .map((r) => r.inputTokens)
      .filter((v): v is number => v !== null),
    50,
  );
  return median === null ? null : shortCircuits * median;
}

export function equivalentCostUsd(runs: readonly RunFact[]): number | null {
  let total = 0;
  let priced = 0;
  for (const run of runs) {
    const link = run.servedLink;
    if (link !== 'groq' && link !== 'google' && link !== 'mistral') {
      continue;
    }
    if (run.inputTokens === null && run.outputTokens === null) {
      continue;
    }
    const price = PRICES_USD_PER_MTOK[link];
    total += ((run.inputTokens ?? 0) * price.input + (run.outputTokens ?? 0) * price.output) / 1e6;
    priced += 1;
  }
  return priced === 0 ? null : Math.round(total * 10_000) / 10_000;
}
