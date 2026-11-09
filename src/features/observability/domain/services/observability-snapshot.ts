import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import { SIGNAL_CATALOGUE } from './signal-catalogue';
import { opsReadings } from './signal-readings-ops';
import { serviceReadings } from './signal-readings-service';

function lookup(id: string): SignalDefinition {
  const found = SIGNAL_CATALOGUE.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Signal inconnu du catalogue : ${id}`);
  }
  return found;
}

export function buildObservabilitySnapshot(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null },
): {
  signals: { definition: SignalDefinition; reading: SignalReading }[];
  traced: number;
  unreadableDetails: number;
} {
  const readings = [
    ...serviceReadings(
      facts.runs,
      facts.rateLimited.map((r) => r.at),
      context.now,
      lookup,
    ),
    ...opsReadings(facts, context, lookup),
  ];
  return {
    signals: SIGNAL_CATALOGUE.map((definition) => ({
      definition,
      reading: readings.find((r) => r.id === definition.id) ?? {
        id: definition.id,
        state: 'not_measured',
        value: null,
        n: 0,
      },
    })),
    traced: facts.runs.length,
    unreadableDetails: facts.unreadableDetails,
  };
}
