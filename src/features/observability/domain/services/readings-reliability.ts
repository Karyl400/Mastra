import type { ShortCircuitFact } from '../ports/observability-facts.repository';
import type { SignalReading } from '../value-objects/signal';
import {
  countBy,
  type Def,
  inWindow,
  judged,
  share,
  stage2Reading,
  type Readings,
} from './reading-kit';

const PRIVATE_KINDS: ReadonlySet<string> = new Set(['distress']);
const PRIVACY_FLOOR = 3;

function masked(counts: Record<string, number>): Record<string, number | string> {
  return Object.fromEntries(
    Object.entries(counts).map(([k, v]) => [
      k,
      PRIVATE_KINDS.has(k) && v < PRIVACY_FLOOR ? 'moins de 3' : v,
    ]),
  );
}

function kindsReading(def: Def, shorts: readonly ShortCircuitFact[]): SignalReading {
  const counts = countBy(shorts, (s) => s.kind);
  const hidden = Object.entries(counts).some(([k, v]) => PRIVATE_KINDS.has(k) && v < PRIVACY_FLOOR);
  const visible = shorts.filter((s) => !(hidden && PRIVATE_KINDS.has(s.kind))).length;
  return judged(def, 'short_circuit_kinds', visible, visible, {
    breakdown: masked(counts),
    ...(hidden ? { detail: { masked: 'oui' } } : {}),
  });
}

export const reliabilityReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const measured = runs.filter((r) => r.failedLinks !== null);
  const failures = measured.flatMap((r) => [...(r.failedLinks ?? [])]);
  const schema400 = failures.filter((f) => f.link === 'groq' && f.kind === 'schema').length;
  const shorts = inWindow(facts.shortCircuits, ctx);
  const limited = inWindow(facts.rateLimited, ctx);
  const denied = inWindow(facts.authzDenied, ctx);
  const fellBack = measured.filter((r) => (r.failedLinks ?? []).length > 0).length;
  return [
    stage2Reading(def, 'link_failures', failures.length, measured.length, runs.length, {
      breakdown: countBy(failures, (f) => `${f.link} · ${f.kind}`),
    }),
    stage2Reading(
      def,
      'fallbacks_per_turn',
      share(fellBack, measured.length),
      measured.length,
      runs.length,
    ),
    stage2Reading(def, 'groq_schema_400', schema400, measured.length, runs.length),
    judged(def, 'security_blocks', runs.filter((r) => r.blocked).length, runs.length),
    judged(def, 'authz_denied', denied.length, denied.length),
    judged(def, 'rate_limited', limited.length, limited.length, {
      breakdown: countBy(limited, (l) => l.rule ?? 'inconnue'),
    }),
    judged(
      def,
      'short_circuit_share',
      share(shorts.length, shorts.length + runs.length),
      shorts.length + runs.length,
    ),
    kindsReading(def, shorts),
  ];
};
