import type { ObservabilityFacts } from '../ports/observability-facts.repository';

function presentValues(values: readonly (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== null))].sort();
}

export function availableValues(facts: ObservabilityFacts): { agents: string[]; links: string[] } {
  return {
    agents: presentValues(facts.runs.map((r) => r.agentId)),
    links: presentValues(facts.runs.map((r) => r.servedLink)).map((l) =>
      l === 'google' ? 'gemini' : l,
    ),
  };
}

export function factCounts(facts: ObservabilityFacts): {
  read: number;
  truncated: boolean;
  unreadableDetails: number;
  notMeasured: number;
} {
  return {
    read: facts.read,
    truncated: facts.truncated,
    unreadableDetails: facts.unreadableDetails,
    notMeasured: facts.runs.filter((r) => !r.stage2).length,
  };
}
