import { sql } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { readOrMark } from '../../../../infrastructure/database/read-or-mark';
import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import {
  OBSERVABILITY_WINDOW_DAYS,
  type ObservabilityFacts,
  type ObservabilityFactsRepository,
} from '../../domain/ports/observability-facts.repository';
import { parseDetails, parseSqliteTime, toRunFact } from './observability-fact-mappers';
import {
  toDedupFact,
  toDispatchFact,
  toHealthFact,
  surfaceOfDm,
  toShortCircuitFact,
} from './observability-event-mappers';

const WINDOW = `-${OBSERVABILITY_WINDOW_DAYS} days`;
const CAP = 3000;

interface Row {
  action: string;
  status: string;
  resource_id: string | null;
  details: unknown;
  created_at: string;
}

export class DrizzleObservabilityFactsRepository implements ObservabilityFactsRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async readFacts(_now: Date): Promise<ObservabilityFacts> {
    const db = this.resolveDb();
    const unreadable: string[] = [];
    const [rows, stranded, lastEvent] = await Promise.all([
      readOrMark(['audit_logs'], unreadable, () =>
        db.all<Row>(sql`
          SELECT action, status, resource_id, details, created_at FROM audit_logs
          WHERE action IN (${AUDIT_ACTIONS.agentRun}, ${AUDIT_ACTIONS.rateLimited},
                           ${AUDIT_ACTIONS.slackDedup}, ${AUDIT_ACTIONS.modelHealth},
                           ${AUDIT_ACTIONS.remindersDispatch}, ${AUDIT_ACTIONS.shortCircuit},
                           ${AUDIT_ACTIONS.authzDenied})
            AND julianday(created_at) >= julianday('now', ${WINDOW})
          ORDER BY created_at DESC
          LIMIT ${CAP}
        `),
      ),
      readOrMark(['notifications'], unreadable, () =>
        db.all<{ stranded: number }>(sql`
          SELECT COUNT(*) AS stranded FROM notifications
          WHERE status = 'sending' AND julianday(updated_at) < julianday('now', '-6 hours')
        `),
      ),
      readOrMark(['audit_logs'], unreadable, () =>
        db.all<{ last: string | null }>(sql`
          SELECT MAX(created_at) AS last FROM audit_logs
          WHERE action IN (${AUDIT_ACTIONS.slackMessage}, ${AUDIT_ACTIONS.agentRun}, ${AUDIT_ACTIONS.rateLimited})
        `),
      ),
    ]);
    return {
      ...this.split(rows),
      strandedReminders: unreadable.includes('notifications')
        ? null
        : Number(stranded[0]?.stranded ?? 0),
      lastSlackEventAt: lastEvent[0]?.last ? parseSqliteTime(lastEvent[0].last) : null,
      unreadableTables: unreadable,
      read: rows.length,
      truncated: rows.length >= CAP,
    };
  }

  private split(rows: Row[]) {
    const facts = {
      runs: [] as ObservabilityFacts['runs'][number][],
      rateLimited: [] as ObservabilityFacts['rateLimited'][number][],
      shortCircuits: [] as ObservabilityFacts['shortCircuits'][number][],
      authzDenied: [] as ObservabilityFacts['authzDenied'][number][],
      dedup: [] as ObservabilityFacts['dedup'][number][],
      health: [] as ObservabilityFacts['health'][number][],
      dispatch: [] as ObservabilityFacts['dispatch'][number][],
      unreadableDetails: 0,
    };
    for (const row of rows) {
      const at = parseSqliteTime(row.created_at);
      const details = parseDetails(row.details);
      if (at === null) {
        facts.unreadableDetails += 1;
        continue;
      }
      if (details === 'unreadable') {
        facts.unreadableDetails += 1;
        if (row.action === AUDIT_ACTIONS.agentRun) {
          facts.runs.push(toRunFact({ at, status: row.status, resourceId: row.resource_id }, null));
        }
        continue;
      }
      this.route(facts, row, at, details);
    }
    return facts;
  }

  private route(
    facts: ReturnType<DrizzleObservabilityFactsRepository['split']>,
    row: Row,
    at: number,
    details: Record<string, unknown> | null,
  ): void {
    const action = row.action;
    if (action === AUDIT_ACTIONS.agentRun) {
      facts.runs.push(toRunFact({ at, status: row.status, resourceId: row.resource_id }, details));
    } else if (action === AUDIT_ACTIONS.rateLimited) {
      facts.rateLimited.push({ at, rule: typeof details?.rule === 'string' ? details.rule : null });
    } else if (routeAccessEvent(facts, row, at, details)) {
      return;
    } else if (action === AUDIT_ACTIONS.slackDedup) {
      const fact = toDedupFact(at, details);
      if (fact) {
        facts.dedup.push(fact);
      }
    } else if (action === AUDIT_ACTIONS.modelHealth) {
      const fact = toHealthFact(at, details);
      if (fact) {
        facts.health.push(fact);
      }
    } else {
      const fact = toDispatchFact(at, details);
      if (fact) {
        facts.dispatch.push(fact);
      }
    }
  }
}

function routeAccessEvent(
  facts: ReturnType<DrizzleObservabilityFactsRepository['split']>,
  row: Row,
  at: number,
  details: Record<string, unknown> | null,
): boolean {
  if (row.action === AUDIT_ACTIONS.shortCircuit) {
    const fact = toShortCircuitFact(at, row.resource_id, details);
    if (fact) {
      facts.shortCircuits.push(fact);
    }
    return true;
  }
  if (row.action === AUDIT_ACTIONS.authzDenied) {
    facts.authzDenied.push({ at, surface: surfaceOfDm(details?.isDirectMessage) });
    return true;
  }
  return false;
}
