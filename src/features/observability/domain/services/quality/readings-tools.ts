import { allWiredTools, isActingTool } from '../../../../../shared/agent-capabilities';
import type { RunFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { DAY, inWindow, nums, share, type Def, type Readings } from '../kit/reading-kit';
import { countBy } from '../kit/reading-series';
import { stage2Reading } from '../kit/reading-verdicts';
import { percentile } from '../kit/signal-stats';
import { spanReadings } from './tool-span-readings';

function callReadings(runs: readonly RunFact[], def: Def) {
  const called = runs.filter((r) => r.toolCalls !== null);
  const calls = called.flatMap((r) => [...(r.toolCalls ?? [])]);
  const acting = calls.filter(isActingTool).length;
  const perTurn = nums(called, (r) => r.toolCalls?.length ?? null);
  const all = runs.length;
  return {
    calls: stage2Reading(def, 'tool_calls', calls.length, called.length, all, {
      breakdown: countBy(calls, (c) => c),
    }),
    acting: stage2Reading(def, 'acting_vs_read', share(acting, calls.length), calls.length, all, {
      breakdown: { agir: acting, lire: calls.length - acting },
    }),
    perTurn: stage2Reading(def, 'tools_per_turn', percentile(perTurn, 95), perTurn.length, all),
  };
}

function neverCalledReading(runsAll: readonly RunFact[], now: number, def: Def): SignalReading {
  const window14 = runsAll.filter((r) => r.at >= now - 14 * DAY && r.at <= now);
  const carrying = window14.filter((r) => r.toolCalls !== null || r.toolSpans !== null);
  const seen = new Set(
    carrying.flatMap((r) => [...(r.toolCalls ?? []), ...(r.toolSpans ?? []).map((s) => s.tool)]),
  );
  const never = allWiredTools().filter((t) => !seen.has(t));
  const value = window14.length === 0 ? null : never.length;
  return stage2Reading(def, 'tools_never_called', value, carrying.length, window14.length, {
    detail: { never: never.join(', ') },
  });
}

export const toolReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const byCall = callReadings(runs, def);
  return [
    byCall.calls,
    ...spanReadings(runs, def),
    byCall.acting,
    byCall.perTurn,
    neverCalledReading(facts.runs, ctx.now, def),
  ];
};
