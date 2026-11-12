import { countBy, inWindow, judged, share, stage2Reading, type Readings } from '../kit/reading-kit';
import { misroutes } from '../kit/run-derivations';

export const routingReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const routed = runs.filter((r) => r.routeTier !== null);
  const tiers = countBy(routed, (r) => r.routeTier);
  const sticky = (tiers.sticky ?? 0) + (tiers.sticky_overridden ?? 0);
  const mis = misroutes(runs);
  const surfaced = runs.filter((r) => r.surface !== null);
  const roled = runs.filter((r) => r.manager !== null);
  return [
    stage2Reading(def, 'route_tiers', routed.length, routed.length, runs.length, {
      breakdown: tiers,
    }),
    stage2Reading(
      def,
      'default_rate',
      share(tiers.default ?? 0, routed.length),
      routed.length,
      runs.length,
    ),
    stage2Reading(
      def,
      'sticky_override_rate',
      share(tiers.sticky_overridden ?? 0, sticky),
      sticky,
      runs.length,
    ),
    stage2Reading(def, 'misroute_rate', share(mis.likely, mis.measured), mis.measured, runs.length),
    stage2Reading(def, 'tier_agent_matrix', routed.length, routed.length, runs.length, {
      breakdown: countBy(routed, (r) => `${r.routeTier} → ${r.agentId ?? 'inconnu'}`),
    }),
    judged(def, 'runs_by_agent', runs.length, runs.length, {
      breakdown: countBy(runs, (r) => r.agentId),
    }),
    stage2Reading(def, 'runs_by_surface', surfaced.length, surfaced.length, runs.length, {
      breakdown: countBy(surfaced, (r) => r.surface),
    }),
    stage2Reading(def, 'runs_by_role', roled.length, roled.length, runs.length, {
      breakdown: countBy(roled, (r) => (r.manager ? 'manager' : 'autres')),
    }),
  ];
};
