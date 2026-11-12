import { agentHasTool } from '../../../../../shared/agent-capabilities';
import type { RunFact } from '../../ports/observability-facts.repository';
import { percentile } from './signal-stats';

export const MAX_TOOL_CALLS = 4;
export const MISROUTE_FOLLOWUP_MS = 600_000;
export const REPHRASE_MS = 120_000;

export const PRICES_USD_PER_MTOK = {
  groq: { input: 0.15, output: 0.6, asOf: '2026-11-09' },
  google: { input: 0.75, output: 3.75, asOf: '2026-11-09' },
  mistral: { input: 0.1, output: 0.1, asOf: '2026-11-09' },
} as const;

export const GROQ_DAILY_TOKEN_QUOTA = { tokens: 200_000, asOf: '2026-11-09' } as const;

export interface TrajectoryVerdict {
  readonly requiredToolMissed: boolean;
  readonly tooManyCalls: boolean;
  readonly toolThrew: boolean;
}

export function trajectory(run: RunFact): TrajectoryVerdict | null {
  if (!run.stage2) {
    return null;
  }
  const calls = run.toolCalls ?? [];
  return {
    requiredToolMissed: run.requiredTool !== null && !calls.includes(run.requiredTool),
    tooManyCalls: calls.length > MAX_TOOL_CALLS,
    toolThrew: (run.toolSpans ?? []).some((s) => s.outcome === 'threw'),
  };
}

export function failsTrajectory(v: TrajectoryVerdict): boolean {
  return v.requiredToolMissed || v.tooManyCalls || v.toolThrew;
}

function byThread(runs: readonly RunFact[]): RunFact[][] {
  const threads = new Map<string, RunFact[]>();
  for (const run of runs) {
    if (run.stage2 && run.threadKey) {
      threads.set(run.threadKey, [...(threads.get(run.threadKey) ?? []), run]);
    }
  }
  return [...threads.values()].map((t) => [...t].sort((a, b) => a.at - b.at));
}

export function misroutes(runs: readonly RunFact[]): { likely: number; measured: number } {
  const measured = runs.filter((r) => r.stage2);
  const flagged = new Set<RunFact>();
  for (const run of measured) {
    if (run.requiredTool && run.agentId && !agentHasTool(run.agentId, run.requiredTool)) {
      flagged.add(run);
    }
  }
  for (const thread of byThread(runs)) {
    thread.forEach((run, i) => {
      const next = thread[i + 1];
      if (next && next.at - run.at < MISROUTE_FOLLOWUP_MS && next.agentId !== run.agentId) {
        flagged.add(run);
      }
    });
  }
  return { likely: flagged.size, measured: measured.length };
}

export function rephrasings(runs: readonly RunFact[]): { count: number; measured: number } {
  let count = 0;
  for (const thread of byThread(runs)) {
    thread.forEach((run, i) => {
      const previous = thread[i - 1];
      if (previous && run.at - previous.at < REPHRASE_MS && (run.actedOn ?? []).length === 0) {
        count += 1;
      }
    });
  }
  return { count, measured: runs.filter((r) => r.stage2).length };
}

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
