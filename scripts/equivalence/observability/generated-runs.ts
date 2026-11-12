import type { RunFact } from '../../../src/features/observability/domain/ports/observability-facts.repository';
import { between, maybe, pickFrom, type Random } from '../seeded-random';
import { measures, stage2Fields, TOOLS, verdicts } from './generated-run-parts';

export const DAY = 86_400_000;

const AGENTS = [
  'onboardingOrchestrator',
  'notificationAgent',
  'knowledgeAgent',
  'recruitmentAgent',
  null,
];
const LINK_MIXES = [
  ['groq', 'google', 'mistral', 'unknown', null],
  ['groq', 'groq', 'groq', 'groq', 'groq', 'groq', 'groq', 'mistral', 'google', null],
  ['groq', 'groq', 'groq', 'mistral', 'mistral', 'unknown'],
  ['groq', 'groq', 'groq', 'groq', 'groq', 'groq', 'groq', 'groq', 'groq', 'mistral'],
] as const;
const FAILURE_RATES = [0.4, 0.02, 0.1, 0.25, 0];
const STAGE1 = {
  routeTier: null,
  requiredTool: null,
  threadKey: null,
  cachedInputTokens: null,
  failedLinks: null,
  toolSpans: null,
  ungrounded: null,
};

export function pastInstant(r: Random, now: number): number {
  return now - Math.floor(r() * 16 * DAY);
}

export interface Profile {
  readonly seed: number;
  readonly now: number;
}

export function generatedRun(r: Random, profile: Profile): RunFact {
  const stage2 = r() < 0.7;
  const calls = maybe(r, 0.8, () =>
    Array.from({ length: between(r, 0, 4) }, () => pickFrom(r, TOOLS)),
  );
  const failing = r() < FAILURE_RATES[profile.seed % FAILURE_RATES.length]!;
  return {
    at: pastInstant(r, profile.now),
    status: failing ? pickFrom(r, ['error', 'timeout']) : 'success',
    agentId: pickFrom(r, AGENTS),
    ...measures(r),
    servedLink: pickFrom(r, LINK_MIXES[profile.seed % LINK_MIXES.length]!),
    ...verdicts(r, calls),
    stage2,
    surface: pickFrom(r, ['dm', 'channel', null] as const),
    manager: pickFrom(r, [true, false, null]),
    ...(stage2 ? stage2Fields(r, calls) : STAGE1),
  };
}
