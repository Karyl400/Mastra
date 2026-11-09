import type {
  DedupFact,
  DedupOutcome,
  DispatchFact,
  HealthFact,
  ShortCircuitFact,
  Surface,
} from '../../domain/ports/observability-facts.repository';
import { count, ms } from './observability-fact-mappers';

const OUTCOMES: readonly DedupOutcome[] = [
  'duplicate_local',
  'duplicate_shared',
  'reclaimed_local',
  'reclaimed_shared',
];

export function surfaceOfDm(isDm: unknown): Surface | null {
  if (isDm === true) {
    return 'dm';
  }
  return isDm === false ? 'channel' : null;
}

export function toShortCircuitFact(
  at: number,
  kind: string | null,
  details: Record<string, unknown> | null,
): ShortCircuitFact | null {
  if (!kind) {
    return null;
  }
  const isDm = details?.isDm;
  return {
    at,
    kind,
    surface: surfaceOfDm(isDm),
    durationMs: ms(details?.durationMs),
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
