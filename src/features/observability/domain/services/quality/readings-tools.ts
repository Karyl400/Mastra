import { allWiredTools, isActingTool } from '../../../../../shared/agent-capabilities';
import type { ToolSpanFact } from '../../ports/observability-facts.repository';
import {
  countBy,
  inWindow,
  DAY,
  nums,
  share,
  stage2Reading,
  type Readings,
} from '../kit/reading-kit';
import { percentile } from '../kit/signal-stats';

export const toolReadings: Readings = (facts, ctx, def) => {
  const runs = inWindow(facts.runs, ctx);
  const spanned = runs.filter((r) => r.toolSpans !== null);
  const spans: ToolSpanFact[] = spanned.flatMap((r) => [...(r.toolSpans ?? [])]);
  const called = runs.filter((r) => r.toolCalls !== null);
  const calls = called.flatMap((r) => [...(r.toolCalls ?? [])]);
  const acting = calls.filter(isActingTool).length;
  const perTurn = nums(called, (r) => r.toolCalls?.length ?? null);
  const window14 = facts.runs.filter((r) => r.at >= ctx.now - 14 * DAY && r.at <= ctx.now);
  const carrying = window14.filter((r) => r.toolCalls !== null || r.toolSpans !== null);
  const seen = new Set(
    carrying.flatMap((r) => [...(r.toolCalls ?? []), ...(r.toolSpans ?? []).map((s) => s.tool)]),
  );
  const wired = allWiredTools();
  const never = wired.filter((t) => !seen.has(t));
  const p95ByTool = Object.fromEntries(
    Object.keys(countBy(spans, (s) => s.tool)).map((t) => [
      t,
      percentile(
        spans.filter((s) => s.tool === t).map((s) => s.durationMs),
        95,
      ),
    ]),
  );
  const rate = (outcome: ToolSpanFact['outcome']) =>
    share(spans.filter((s) => s.outcome === outcome).length, spans.length);
  return [
    stage2Reading(def, 'tool_calls', calls.length, called.length, runs.length, {
      breakdown: countBy(calls, (c) => c),
    }),
    stage2Reading(
      def,
      'tool_latency',
      percentile(
        spans.map((s) => s.durationMs),
        95,
      ),
      spans.length,
      runs.length,
      {
        breakdown: p95ByTool,
      },
    ),
    stage2Reading(def, 'tool_failure_rate', rate('threw'), spans.length, runs.length),
    stage2Reading(def, 'tool_denial_rate', rate('denied'), spans.length, runs.length),
    stage2Reading(def, 'acting_vs_read', share(acting, calls.length), calls.length, runs.length, {
      breakdown: { agir: acting, lire: calls.length - acting },
    }),
    stage2Reading(def, 'tools_per_turn', percentile(perTurn, 95), perTurn.length, runs.length),
    stage2Reading(
      def,
      'tools_never_called',
      window14.length === 0 ? null : never.length,
      carrying.length,
      window14.length,
      {
        detail: { never: never.join(', ') },
      },
    ),
  ];
};
