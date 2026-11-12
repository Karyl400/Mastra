import type { RunFact, ToolSpanFact } from '../../ports/observability-facts.repository';
import type { SignalReading } from '../../value-objects/signal';
import { percentileOf, share, type Def } from '../kit/reading-kit';
import { countBy } from '../kit/reading-series';
import { stage2Reading } from '../kit/reading-verdicts';

function outcomeShare(spans: readonly ToolSpanFact[], outcome: ToolSpanFact['outcome']) {
  return share(spans.filter((s) => s.outcome === outcome).length, spans.length);
}

function p95ByTool(spans: readonly ToolSpanFact[]) {
  const tools = Object.keys(countBy(spans, (s) => s.tool));
  return Object.fromEntries(
    tools.map((t) => [
      t,
      percentileOf(
        spans.filter((s) => s.tool === t),
        95,
        (s) => s.durationMs,
      ),
    ]),
  );
}

export function spanReadings(runs: readonly RunFact[], def: Def): SignalReading[] {
  const spanned = runs.filter((r) => r.toolSpans !== null);
  const spans: ToolSpanFact[] = spanned.flatMap((r) => [...(r.toolSpans ?? [])]);
  const latency = percentileOf(spans, 95, (s) => s.durationMs);
  const [n, all] = [spans.length, runs.length];
  return [
    stage2Reading(def, 'tool_latency', latency, n, all, { breakdown: p95ByTool(spans) }),
    stage2Reading(def, 'tool_failure_rate', outcomeShare(spans, 'threw'), n, all),
    stage2Reading(def, 'tool_denial_rate', outcomeShare(spans, 'denied'), n, all),
  ];
}
