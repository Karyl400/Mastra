import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import type {
  AuthzDeniedFact,
  DedupFact,
  DispatchFact,
  HealthFact,
  RateLimitedFact,
  RunFact,
  ShortCircuitFact,
} from '../../domain/ports/observability-facts.repository';
import {
  surfaceOfDm,
  toDedupFact,
  toDispatchFact,
  toHealthFact,
  toShortCircuitFact,
} from './observability-event-mappers';
import { toRunFact } from './observability-fact-mappers';
import { parseDetails, parseSqliteTime } from './row-parsing';

export interface AuditRow {
  action: string;
  status: string;
  resource_id: string | null;
  details: unknown;
  created_at: string;
}

type Details = Record<string, unknown> | null;

function emptyBuckets() {
  return {
    runs: [] as RunFact[],
    rateLimited: [] as RateLimitedFact[],
    shortCircuits: [] as ShortCircuitFact[],
    authzDenied: [] as AuthzDeniedFact[],
    dedup: [] as DedupFact[],
    health: [] as HealthFact[],
    dispatch: [] as DispatchFact[],
    unreadableDetails: 0,
  };
}

export type FactBuckets = ReturnType<typeof emptyBuckets>;

function pushed<T>(list: T[], fact: T | null): void {
  if (fact) {
    list.push(fact);
  }
}

function routeTurnEvent(facts: FactBuckets, row: AuditRow, at: number, details: Details): boolean {
  if (row.action === AUDIT_ACTIONS.agentRun) {
    facts.runs.push(toRunFact({ at, status: row.status, resourceId: row.resource_id }, details));
  } else if (row.action === AUDIT_ACTIONS.rateLimited) {
    facts.rateLimited.push({ at, rule: typeof details?.rule === 'string' ? details.rule : null });
  } else if (row.action === AUDIT_ACTIONS.shortCircuit) {
    pushed(facts.shortCircuits, toShortCircuitFact(at, row.resource_id, details));
  } else if (row.action === AUDIT_ACTIONS.authzDenied) {
    facts.authzDenied.push({ at, surface: surfaceOfDm(details?.isDirectMessage) });
  } else {
    return false;
  }
  return true;
}

function routeOpsEvent(facts: FactBuckets, row: AuditRow, at: number, details: Details): void {
  if (row.action === AUDIT_ACTIONS.slackDedup) {
    pushed(facts.dedup, toDedupFact(at, details));
  } else if (row.action === AUDIT_ACTIONS.modelHealth) {
    pushed(facts.health, toHealthFact(at, details));
  } else {
    pushed(facts.dispatch, toDispatchFact(at, details));
  }
}

export function splitRows(rows: readonly AuditRow[]): FactBuckets {
  const facts = emptyBuckets();
  for (const row of rows) {
    const at = parseSqliteTime(row.created_at);
    const details = parseDetails(row.details);
    if (at === null || details === 'unreadable') {
      facts.unreadableDetails += 1;
      if (at !== null && row.action === AUDIT_ACTIONS.agentRun) {
        facts.runs.push(toRunFact({ at, status: row.status, resourceId: row.resource_id }, null));
      }
    } else if (!routeTurnEvent(facts, row, at, details)) {
      routeOpsEvent(facts, row, at, details);
    }
  }
  return facts;
}
