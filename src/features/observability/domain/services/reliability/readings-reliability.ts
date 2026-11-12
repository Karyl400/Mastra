import type { ShortCircuitFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import {
  countBy,
  type Def,
  disclosable,
  inWindow,
  maskedKinds,
  judged,
  share,
  stage2Reading,
  type Readings,
} from '../kit/reading-kit';

function kindsReading(def: Def, shorts: readonly ShortCircuitFact[]): SignalReading {
  const hidden = maskedKinds(shorts);
  const counts = countBy(shorts, (s) => s.kind);
  const breakdown = Object.fromEntries(
    Object.entries(counts).map(([k, v]) => [k, hidden.has(k) ? 'moins de 3' : v]),
  );
  const visible = disclosable(shorts).length;
  return judged(def, 'short_circuit_kinds', visible, visible, {
    breakdown,
    ...(hidden.size > 0 ? { detail: { masked: 'oui' } } : {}),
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
      share(disclosable(shorts).length, disclosable(shorts).length + runs.length),
      disclosable(shorts).length + runs.length,
    ),
    kindsReading(def, shorts),
  ];
};
