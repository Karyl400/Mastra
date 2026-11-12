import { sql } from 'drizzle-orm';

import type { DatabaseInstance } from '../../../../infrastructure/database/connection';
import { readOrMark } from '../../../../infrastructure/database/read-or-mark';
import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import { OBSERVABILITY_WINDOW_DAYS } from '../../domain/ports/observability-facts.repository';
import type { AuditRow } from './audit-row-routing';
import { parseSqliteTime } from './row-parsing';

const WINDOW = `-${OBSERVABILITY_WINDOW_DAYS} days`;
export const CAP = 3000;

export function readAuditRows(db: DatabaseInstance, unreadable: string[]): Promise<AuditRow[]> {
  return readOrMark(['audit_logs'], unreadable, () =>
    db.all<AuditRow>(sql`
      SELECT action, status, resource_id, details, created_at FROM audit_logs
      WHERE action IN (${AUDIT_ACTIONS.agentRun}, ${AUDIT_ACTIONS.rateLimited},
                       ${AUDIT_ACTIONS.slackDedup}, ${AUDIT_ACTIONS.modelHealth},
                       ${AUDIT_ACTIONS.remindersDispatch}, ${AUDIT_ACTIONS.shortCircuit},
                       ${AUDIT_ACTIONS.authzDenied})
        AND julianday(created_at) >= julianday('now', ${WINDOW})
      ORDER BY created_at DESC
      LIMIT ${CAP}
    `),
  );
}

export async function readStrandedReminders(
  db: DatabaseInstance,
  unreadable: string[],
): Promise<number | null> {
  const rows = await readOrMark(['notifications'], unreadable, () =>
    db.all<{ stranded: number }>(sql`
      SELECT COUNT(*) AS stranded FROM notifications
      WHERE status = 'sending' AND julianday(updated_at) < julianday('now', '-6 hours')
    `),
  );
  return unreadable.includes('notifications') ? null : Number(rows[0]?.stranded ?? 0);
}

export async function readLastSlackEvent(
  db: DatabaseInstance,
  unreadable: string[],
): Promise<number | null> {
  const rows = await readOrMark(['audit_logs'], unreadable, () =>
    db.all<{ last: string | null }>(sql`
      SELECT MAX(created_at) AS last FROM audit_logs
      WHERE action IN (${AUDIT_ACTIONS.slackMessage}, ${AUDIT_ACTIONS.agentRun}, ${AUDIT_ACTIONS.rateLimited})
    `),
  );
  return rows[0]?.last ? parseSqliteTime(rows[0].last) : null;
}
