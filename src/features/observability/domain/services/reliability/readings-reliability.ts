import type {
  ObservabilityFacts,
  RunFact,
  ShortCircuitFact,
} from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { type Def, inWindow, share, type ReadingContext, type Readings } from '../kit/reading-kit';
import { disclosable, maskedKinds } from '../kit/privacy-floor';
import { countBy } from '../kit/reading-series';
import { stage2Reading, judged } from '../kit/reading-verdicts';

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

function linkReadings(runs: readonly RunFact[], def: Def): SignalReading[] {
  const measured = runs.filter((r) => r.failedLinks !== null);
  const failures = measured.flatMap((r) => [...(r.failedLinks ?? [])]);
  const schema400 = failures.filter((f) => f.link === 'groq' && f.kind === 'schema').length;
  const fellBack = measured.filter((r) => (r.failedLinks ?? []).length > 0).length;
  const [n, all] = [measured.length, runs.length];
  return [
    stage2Reading(def, 'link_failures', failures.length, n, all, {
      breakdown: countBy(failures, (f) => `${f.link} · ${f.kind}`),
    }),
    stage2Reading(def, 'fallbacks_per_turn', share(fellBack, n), n, all),
    stage2Reading(def, 'groq_schema_400', schema400, n, all),
  ];
}

function guardReadings(
  facts: ObservabilityFacts,
  ctx: ReadingContext,
  runs: readonly RunFact[],
  def: Def,
): SignalReading[] {
  const shorts = inWindow(facts.shortCircuits, ctx);
  const limited = inWindow(facts.rateLimited, ctx);
  const denied = inWindow(facts.authzDenied, ctx);
  const answered = disclosable(shorts).length + runs.length;
  return [
    judged(def, 'security_blocks', runs.filter((r) => r.blocked).length, runs.length),
    judged(def, 'authz_denied', denied.length, denied.length),
    judged(def, 'rate_limited', limited.length, limited.length, {
      breakdown: countBy(limited, (l) => l.rule ?? 'inconnue'),
    }),
    judged(def, 'short_circuit_share', share(disclosable(shorts).length, answered), answered),
    kindsReading(def, shorts),
  ];
}

export const reliabilityReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  return [...linkReadings(runs, def), ...guardReadings(facts, ctx, runs, def)];
};
