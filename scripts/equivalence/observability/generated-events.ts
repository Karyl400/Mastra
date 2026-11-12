import type { ShortCircuitFact } from '../../../src/features/observability/domain/ports/observability-facts.repository';
import { between, maybe, pickFrom, type Random } from '../seeded-random';
import { pastInstant, type Profile } from './generated-runs';

const KINDS = [
  'bare_greeting',
  'file_share',
  'no_text',
  'too_long',
  'forget',
  'pin_fact',
  'profile_request',
  'profile_done',
];
const SURFACES = ['dm', 'channel', null] as const;

function shortCircuit(r: Random, profile: Profile, kind: string): ShortCircuitFact {
  return {
    at: pastInstant(r, profile.now),
    kind,
    surface: pickFrom(r, SURFACES),
    durationMs: maybe(r, 0.8, () => between(r, 20, 2500)),
  };
}

export function generatedShortCircuits(r: Random, profile: Profile): ShortCircuitFact[] {
  const ordinary = Array.from({ length: between(r, 10, 60) }, () =>
    shortCircuit(r, profile, pickFrom(r, KINDS)),
  );
  const distress = profile.seed % 3 === 0 ? 2 : between(r, 3, 6);
  return [
    ...ordinary,
    ...Array.from({ length: distress }, () => shortCircuit(r, profile, 'distress')),
  ];
}

export function guardEvents(r: Random, profile: Profile) {
  return {
    rateLimited: Array.from({ length: between(r, 0, 30) }, () => ({
      at: pastInstant(r, profile.now),
      rule: pickFrom(r, ['daily', 'burst', null]),
    })),
    authzDenied: Array.from({ length: between(r, 0, 12) }, () => ({
      at: pastInstant(r, profile.now),
      surface: pickFrom(r, SURFACES),
    })),
  };
}
