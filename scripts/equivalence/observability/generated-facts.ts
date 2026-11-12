import type { ObservabilityFacts } from '../../../src/features/observability/domain/ports/observability-facts.repository';
import { between, maybe, seeded } from '../seeded-random';
import { generatedShortCircuits, guardEvents } from './generated-events';
import { platformEvents } from './generated-platform';
import { DAY, generatedRun } from './generated-runs';

export function generatedFacts(seed: number, now: number): ObservabilityFacts {
  const r = seeded(seed);
  const profile = { seed, now };
  const runCount = seed % 5 === 0 ? 0 : 260;
  return {
    runs: Array.from({ length: runCount }, () => generatedRun(r, profile)),
    shortCircuits: generatedShortCircuits(r, profile),
    ...guardEvents(r, profile),
    ...platformEvents(r, profile),
    strandedReminders: maybe(r, 0.7, () => between(r, 0, 3)),
    lastSlackEventAt: maybe(r, 0.9, () => now - between(r, 0, 3 * DAY)),
    unreadableTables: r() < 0.2 ? ['audit_logs'] : [],
    unreadableDetails: between(r, 0, 4),
    read: runCount,
    truncated: r() < 0.1,
  };
}
