import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import {
  activeDimensions,
  DEFAULT_FILTERS,
  filterFacts,
  WINDOW_DAYS,
  type FactFilters,
} from './fact-filters';
import { driftReadings } from './readings-drift';
import { latencyReadings } from './readings-latency';
import { overviewReadings } from './readings-overview';
import { qualityReadings } from './readings-quality';
import { reliabilityReadings } from './readings-reliability';
import { routingReadings } from './readings-routing';
import { tokenReadings } from './readings-tokens';
import { toolReadings } from './readings-tools';
import type { ReadingContext, Readings } from './reading-kit';
import { SIGNAL_CATALOGUE } from './signal-catalogue';
import { opsReadings } from './signal-readings-ops';
import { serviceReadings } from './signal-readings-service';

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

function readAll(facts: ObservabilityFacts, ctx: ReadingContext): Map<string, SignalReading> {
  return new Map(GROUPS.flatMap((g) => g(facts, ctx, lookup)).map((r) => [r.id, r]));
}

function presentValues(values: readonly (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== null))].sort();
}

export function buildObservabilitySnapshot(
  facts: ObservabilityFacts,
  context: { now: number; deploymentCommit: string | null; filters?: FactFilters },
): {
  signals: { definition: SignalDefinition; reading: SignalReading }[];
  traced: number;
  unreadableDetails: number;
  filters: FactFilters;
  available: { agents: string[]; links: string[] };
  facts: { read: number; truncated: boolean; unreadableDetails: number; notMeasured: number };
} {
  const filters = context.filters ?? DEFAULT_FILTERS;
  const ctx: ReadingContext = {
    now: context.now,
    days: WINDOW_DAYS[filters.window],
    deploymentCommit: context.deploymentCommit,
  };
  const active = activeDimensions(filters);
  const filtered = readAll(filterFacts(facts, filters), ctx);
  const whole = active.length > 0 ? readAll(facts, ctx) : filtered;
  const signals = SIGNAL_CATALOGUE.map((definition) => {
    const missing = active.filter((d) => !definition.filterableBy.includes(d));
    const source = missing.length > 0 ? whole : filtered;
    const reading: SignalReading = source.get(definition.id) ?? {
      id: definition.id,
      state: 'not_measured',
      value: null,
      n: 0,
    };
    return {
      definition,
      reading: missing.length > 0 ? { ...reading, unfiltered: missing } : reading,
    };
  });
  return {
    signals,
    traced: facts.runs.length,
    unreadableDetails: facts.unreadableDetails,
    filters,
    available: {
      agents: presentValues(facts.runs.map((r) => r.agentId)),
      links: presentValues(facts.runs.map((r) => r.servedLink)).map((l) =>
        l === 'google' ? 'gemini' : l,
      ),
    },
    facts: {
      read: facts.read,
      truncated: facts.truncated,
      unreadableDetails: facts.unreadableDetails,
      notMeasured: facts.runs.filter((r) => !r.stage2).length,
    },
  };
}
