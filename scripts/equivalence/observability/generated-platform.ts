import type {
  DedupFact,
  DispatchFact,
  HealthFact,
  ObservabilityFacts,
} from '../../../src/features/observability/domain/ports/observability-facts.repository';
import { between, maybe, pickFrom, type Random } from '../seeded-random';
import { pastInstant, type Profile } from './generated-runs';

const DEDUP = [
  'duplicate_local',
  'duplicate_shared',
  'reclaimed_local',
  'reclaimed_shared',
] as const;

function dedupFact(r: Random, now: number): DedupFact {
  return {
    at: pastInstant(r, now),
    outcome: pickFrom(r, DEDUP),
    retryNum: maybe(r, 0.6, () => between(r, 1, 3)),
  };
}

function healthFact(r: Random, now: number): HealthFact {
  const links = ['groq', 'google', 'mistral'].map((id) => ({
    id,
    ok: r() < 0.8,
    ms: between(r, 100, 9000),
  }));
  return { at: pastInstant(r, now), links };
}

function dispatchFact(r: Random, now: number): DispatchFact {
  return {
    at: pastInstant(r, now),
    due: between(r, 0, 5),
    sent: between(r, 0, 5),
    failed: between(r, 0, 2),
    skipped: between(r, 0, 2),
    stale: between(r, 0, 1),
  };
}

export function platformEvents(
  r: Random,
  profile: Profile,
): Pick<ObservabilityFacts, 'dedup' | 'health' | 'dispatch'> {
  return {
    dedup: Array.from({ length: between(r, 0, 20) }, () => dedupFact(r, profile.now)),
    health: Array.from({ length: between(r, 0, 16) }, () => healthFact(r, profile.now)),
    dispatch: Array.from({ length: between(r, 0, 16) }, () => dispatchFact(r, profile.now)),
  };
}
