import type { ObservabilityFacts, RunFact, Surface } from '../ports/observability-facts.repository';
import { activeDimensions, type FactFilters, type SurfaceFilter } from './fact-filters';

export const LINK_FACT: Readonly<Record<string, string>> = {
  groq: 'groq',
  gemini: 'google',
  mistral: 'mistral',
  unknown: 'unknown',
};

export function keepsSurface(surface: Surface | null, filter: SurfaceFilter): boolean {
  return filter === 'all' || surface === filter;
}

export function keepsRun(run: RunFact, filters: FactFilters): boolean {
  return (
    (filters.agent === 'all' || run.agentId === filters.agent) &&
    (filters.link === 'all' || run.servedLink === LINK_FACT[filters.link]) &&
    keepsSurface(run.surface, filters.surface)
  );
}

export function filterFacts(facts: ObservabilityFacts, filters: FactFilters): ObservabilityFacts {
  if (activeDimensions(filters).length === 0) {
    return facts;
  }
  return {
    ...facts,
    runs: facts.runs.filter((r) => keepsRun(r, filters)),
    shortCircuits: facts.shortCircuits.filter((s) => keepsSurface(s.surface, filters.surface)),
    authzDenied: facts.authzDenied.filter((a) => keepsSurface(a.surface, filters.surface)),
  };
}
