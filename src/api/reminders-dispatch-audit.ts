import type { AuditEntry } from '../infrastructure/audit/audit-log';
import type { DispatchReport } from '../features/notification/application/services/dispatch-due-reminders';
import type { LinkHealth } from '../shared/llm/model-health';
import { AUDIT_ACTIONS } from '../shared/audit-actions';

export function healthAuditEntry(links: readonly LinkHealth[]): AuditEntry {
  return {
    action: AUDIT_ACTIONS.modelHealth,
    actorId: 'cron',
    actorType: 'system',
    status: links.every((link) => link.ok) ? 'success' : 'failure',
    details: {
      links: links.map((link) => ({
        id: link.id,
        ok: link.ok,
        ms: link.ms,
        ...(link.error ? { error: link.error } : {}),
      })),
    },
  };
}

export function dispatchAuditEntry(report: DispatchReport): AuditEntry {
  return {
    action: AUDIT_ACTIONS.remindersDispatch,
    actorId: 'cron',
    actorType: 'system',
    status: report.failed > 0 ? 'failure' : 'success',
    details: {
      due: report.due,
      sent: report.sent,
      failed: report.failed,
      skipped: report.skipped,
      stale: report.stale,
    },
  };
}
