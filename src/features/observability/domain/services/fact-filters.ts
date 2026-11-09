import type { ObservabilityFacts, RunFact, Surface } from '../ports/observability-facts.repository';

export type WindowFilter = '24h' | '7d' | '14d';
export type LinkFilter = 'all' | 'groq' | 'gemini' | 'mistral' | 'unknown';
export type SurfaceFilter = 'all' | 'dm' | 'channel';
export type FilterDimension = 'agent' | 'link' | 'surface';

export interface FactFilters {
  readonly window: WindowFilter;
  readonly agent: string;
  readonly link: LinkFilter;
  readonly surface: SurfaceFilter;
}

export const DEFAULT_FILTERS: FactFilters = {
  window: '7d',
  agent: 'all',
  link: 'all',
  surface: 'all',
};

export const WINDOW_DAYS: Readonly<Record<WindowFilter, number>> = { '24h': 1, '7d': 7, '14d': 14 };

const WINDOWS: readonly string[] = ['24h', '7d', '14d'];
const LINKS: readonly string[] = ['all', 'groq', 'gemini', 'mistral', 'unknown'];
const SURFACES: readonly string[] = ['all', 'dm', 'channel'];
const LINK_FACT: Readonly<Record<string, string>> = {
  groq: 'groq',
  gemini: 'google',
  mistral: 'mistral',
  unknown: 'unknown',
};

export function parseFilters(
  query: Readonly<Record<string, string | undefined>>,
  knownAgents: readonly string[],
): { ok: true; filters: FactFilters } | { ok: false; invalid: string } {
  const window = query.window ?? DEFAULT_FILTERS.window;
  const agent = query.agent ?? DEFAULT_FILTERS.agent;
  const link = query.link ?? DEFAULT_FILTERS.link;
  const surface = query.surface ?? DEFAULT_FILTERS.surface;
  if (!WINDOWS.includes(window)) {
    return { ok: false, invalid: 'window' };
  }
  if (agent !== 'all' && !knownAgents.includes(agent)) {
    return { ok: false, invalid: 'agent' };
  }
  if (!LINKS.includes(link)) {
    return { ok: false, invalid: 'link' };
  }
  if (!SURFACES.includes(surface)) {
    return { ok: false, invalid: 'surface' };
  }
  return {
    ok: true,
    filters: {
      window: window as WindowFilter,
      agent,
      link: link as LinkFilter,
      surface: surface as SurfaceFilter,
    },
  };
}

export function activeDimensions(filters: FactFilters): FilterDimension[] {
  return (['agent', 'link', 'surface'] as const).filter((d) => filters[d] !== 'all');
}

function keepsSurface(surface: Surface | null, filter: SurfaceFilter): boolean {
  return filter === 'all' || surface === filter;
}

function keepsRun(run: RunFact, filters: FactFilters): boolean {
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
