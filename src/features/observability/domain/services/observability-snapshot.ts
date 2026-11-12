import type { ObservabilityFacts } from '../ports/observability-facts.repository';
import type { SignalDefinition, SignalReading } from '../value-objects/signal';
import {
  activeDimensions,
  DEFAULT_FILTERS,
  WINDOW_DAYS,
  type FactFilters,
  type FilterDimension,
} from './fact-filters';
import { filterFacts } from './fact-filtering';
import type { ReadingContext } from './kit/reading-kit';
import { readAll } from './readings-registry';
import { SIGNAL_CATALOGUE } from './signal-catalogue';
import { availableValues, factCounts } from './snapshot-facts';

export interface SnapshotContext {
  readonly now: number;
  readonly deploymentCommit: string | null;
  readonly filters?: FactFilters;
}

export interface ObservabilitySnapshot {
  signals: { definition: SignalDefinition; reading: SignalReading }[];
  traced: number;
  unreadableDetails: number;
  filters: FactFilters;
  available: ReturnType<typeof availableValues>;
  facts: ReturnType<typeof factCounts>;
}

type ReadingMap = Map<string, SignalReading>;

function signalEntries(
  filtered: ReadingMap,
  whole: ReadingMap,
  active: readonly FilterDimension[],
): ObservabilitySnapshot['signals'] {
  return SIGNAL_CATALOGUE.map((definition) => {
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
}

function readingContext(context: SnapshotContext, filters: FactFilters): ReadingContext {
  return {
    now: context.now,
    days: WINDOW_DAYS[filters.window],
    deploymentCommit: context.deploymentCommit,
  };
}

export function buildObservabilitySnapshot(
  facts: ObservabilityFacts,
  context: SnapshotContext,
): ObservabilitySnapshot {
  const filters = context.filters ?? DEFAULT_FILTERS;
  const ctx = readingContext(context, filters);
  const active = activeDimensions(filters);
  const filtered = readAll(filterFacts(facts, filters), ctx);
  const whole = active.length > 0 ? readAll(facts, ctx) : filtered;
  return {
    signals: signalEntries(filtered, whole, active),
    traced: facts.runs.length,
    unreadableDetails: facts.unreadableDetails,
    filters,
    available: availableValues(facts),
    facts: factCounts(facts),
  };
}
