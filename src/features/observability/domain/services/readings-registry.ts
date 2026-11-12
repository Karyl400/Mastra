import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import { driftReadings } from './drift/readings-drift';
import type { ReadingContext, Readings } from './kit/reading-kit';
import { latencyReadings } from './latency/readings-latency';
import { serviceReadings } from './latency/signal-readings-service';
import { opsReadings } from './ops/signal-readings-ops';
import { overviewReadings } from './overview/readings-overview';
import { qualityReadings } from './quality/readings-quality';
import { toolReadings } from './quality/readings-tools';
import { reliabilityReadings } from './reliability/readings-reliability';
import { SIGNAL_CATALOGUE } from './signal-catalogue';
import { routingReadings } from './usage/readings-routing';
import { tokenReadings } from './usage/readings-tokens';

const GROUPS: readonly Readings[] = [
  overviewReadings,
  serviceReadings,
  latencyReadings,
  tokenReadings,
  qualityReadings,
  toolReadings,
  routingReadings,
  reliabilityReadings,
  opsReadings,
  driftReadings,
];

function lookup(id: string): SignalDefinition {
  const found = SIGNAL_CATALOGUE.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Signal inconnu du catalogue : ${id}`);
  }
  return found;
}

export function readAll(
  facts: ObservabilityFacts,
  ctx: ReadingContext,
): Map<string, SignalReading> {
  return new Map(GROUPS.flatMap((g) => g(facts, ctx, lookup)).map((r) => [r.id, r]));
}
