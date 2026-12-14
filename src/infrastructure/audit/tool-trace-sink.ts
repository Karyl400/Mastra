import { AUDIT_ACTIONS } from '../../shared/audit-actions';
import type { ToolTraceSink } from '../../shared/agent-runtime';
import { writeAuditLog } from './audit-log';

export function createAuditToolTraceSink(
  write: typeof writeAuditLog = writeAuditLog,
): ToolTraceSink {
  return {
    record: (entry) =>
      write({
        action: AUDIT_ACTIONS.toolCall,
        actorId: 'agent',
        actorType: 'system',
        resourceType: 'tool',
        resourceId: entry.tool,
        status: entry.status === 'error' ? 'failure' : 'success',
        details: {
          outcome: entry.status,
          reason: entry.reason ?? null,
          durationMs: entry.durationMs,
        },
      }),
  };
}
