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

type FilterQuery = Readonly<Record<string, string | undefined>>;
type Choice = Record<keyof FactFilters, string>;

function chosen(query: FilterQuery): Choice {
  return {
    window: query.window ?? DEFAULT_FILTERS.window,
    agent: query.agent ?? DEFAULT_FILTERS.agent,
    link: query.link ?? DEFAULT_FILTERS.link,
    surface: query.surface ?? DEFAULT_FILTERS.surface,
  };
}

function firstInvalid(choice: Choice, knownAgents: readonly string[]): keyof FactFilters | null {
  if (!WINDOWS.includes(choice.window)) {
    return 'window';
  }
  if (choice.agent !== 'all' && !knownAgents.includes(choice.agent)) {
    return 'agent';
  }
  if (!LINKS.includes(choice.link)) {
    return 'link';
  }
  return SURFACES.includes(choice.surface) ? null : 'surface';
}

export function parseFilters(
  query: FilterQuery,
  knownAgents: readonly string[],
): { ok: true; filters: FactFilters } | { ok: false; invalid: string } {
  const choice = chosen(query);
  const invalid = firstInvalid(choice, knownAgents);
  return invalid === null ? { ok: true, filters: choice as FactFilters } : { ok: false, invalid };
}

export function activeDimensions(filters: FactFilters): FilterDimension[] {
  return (['agent', 'link', 'surface'] as const).filter((d) => filters[d] !== 'all');
}
