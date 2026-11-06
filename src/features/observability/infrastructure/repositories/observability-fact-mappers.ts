import type {
  DedupFact,
  DedupOutcome,
  DispatchFact,
  HealthFact,
  RunFact,
  ServedLinkFact,
} from '../../domain/ports/observability-facts.repository';

const OUTCOMES: readonly DedupOutcome[] = [
  'duplicate_local',
  'duplicate_shared',
  'reclaimed_local',
  'reclaimed_shared',
];
const LINKS: readonly string[] = ['groq', 'google', 'mistral', 'unknown'];

export function parseSqliteTime(raw: string): number | null {
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
}

export function parseDetails(raw: unknown): Record<string, unknown> | null | 'unreadable' {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  try {
    const parsed: unknown = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

function ms(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function toRunFact(
  at: number,
  status: string,
  details: Record<string, unknown> | null,
): RunFact {
  const d = details ?? {};
  const link =
    typeof d.servedLink === 'string' && LINKS.includes(d.servedLink)
      ? (d.servedLink as ServedLinkFact)
      : null;
  return {
    at,
    status,
    durationMs: ms(d.durationMs),
    queueMs: ms(d.queueMs),
    firstSignalMs: ms(d.firstSignalMs),
    modelMs: ms(d.modelMs),
    postMs: ms(d.postMs),
    servedLink: link,
  };
}

export function toDedupFact(at: number, details: Record<string, unknown> | null): DedupFact | null {
  const outcome = details?.outcome;
  if (typeof outcome !== 'string' || !OUTCOMES.includes(outcome as DedupOutcome)) {
    return null;
  }
  const retry = details?.retryNum;
  return {
    at,
    outcome: outcome as DedupOutcome,
    retryNum: typeof retry === 'number' ? retry : null,
  };
}

export function toHealthFact(
  at: number,
  details: Record<string, unknown> | null,
): HealthFact | null {
  const links = details?.links;
  if (!Array.isArray(links)) {
    return null;
  }
  return {
    at,
    links: links
      .filter((l): l is Record<string, unknown> => Boolean(l) && typeof l === 'object')
      .map((l) => ({
        id: String(l.id ?? 'inconnu'),
        ok: l.ok === true,
        ms: count(l.ms),
        ...(typeof l.error === 'string' ? { error: l.error.slice(0, 200) } : {}),
      })),
  };
}

export function toDispatchFact(
  at: number,
  details: Record<string, unknown> | null,
): DispatchFact | null {
  if (!details) {
    return null;
  }
  return {
    at,
    due: count(details.due),
    sent: count(details.sent),
    failed: count(details.failed),
    skipped: count(details.skipped),
    stale: count(details.stale),
  };
}
