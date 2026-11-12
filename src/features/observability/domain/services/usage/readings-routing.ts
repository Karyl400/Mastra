import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { inWindow, share, type Def, type Readings } from '../kit/reading-kit';
import { countBy } from '../kit/reading-series';
import { stage2Reading, judged } from '../kit/reading-verdicts';
import { misroutes } from '../kit/run-derivations';

function tierReadings(runs: readonly RunFact[], def: Def): SignalReading[] {
  const routed = runs.filter((r) => r.routeTier !== null);
  const tiers = countBy(routed, (r) => r.routeTier);
  const sticky = (tiers.sticky ?? 0) + (tiers.sticky_overridden ?? 0);
  const overridden = share(tiers.sticky_overridden ?? 0, sticky);
  const mis = misroutes(runs);
  const [n, all] = [routed.length, runs.length];
  return [
    stage2Reading(def, 'route_tiers', n, n, all, { breakdown: tiers }),
    stage2Reading(def, 'default_rate', share(tiers.default ?? 0, n), n, all),
    stage2Reading(def, 'sticky_override_rate', overridden, sticky, all),
    stage2Reading(def, 'misroute_rate', share(mis.likely, mis.measured), mis.measured, all),
    stage2Reading(def, 'tier_agent_matrix', n, n, all, {
      breakdown: countBy(routed, (r) => `${r.routeTier} → ${r.agentId ?? 'inconnu'}`),
    }),
  ];
}

function populationReadings(runs: readonly RunFact[], def: Def): SignalReading[] {
  const surfaced = runs.filter((r) => r.surface !== null);
  const roled = runs.filter((r) => r.manager !== null);
  const all = runs.length;
  return [
    judged(def, 'runs_by_agent', all, all, { breakdown: countBy(runs, (r) => r.agentId) }),
    stage2Reading(def, 'runs_by_surface', surfaced.length, surfaced.length, all, {
      breakdown: countBy(surfaced, (r) => r.surface),
    }),
    stage2Reading(def, 'runs_by_role', roled.length, roled.length, all, {
      breakdown: countBy(roled, (r) => (r.manager ? 'manager' : 'autres')),
    }),
  ];
}

export const routingReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  return [...tierReadings(runs, def), ...populationReadings(runs, def)];
};
