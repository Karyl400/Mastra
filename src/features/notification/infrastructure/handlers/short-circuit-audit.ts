import { AUDIT_ACTIONS } from '../../../../shared/audit-actions';
import { logger } from '../../../../shared/logger';
import { PRIVATE_KINDS } from '../../../../shared/private-kinds';
import type { SlackHandlerInternals } from './handler-internals';

function elapsedSince(messageTs: string | undefined): number | null {
  const seconds = Number(messageTs);
  return messageTs && Number.isFinite(seconds) ? Math.max(0, Date.now() - seconds * 1000) : null;
}

export function auditShortCircuit(
  self: Pick<SlackHandlerInternals, 'audit'>,
  entry: { kind: string; user?: string; isDirectMessage: boolean; messageTs?: string },
): void {
  void Promise.resolve()
    .then(() =>
      self.audit({
        action: AUDIT_ACTIONS.shortCircuit,
        actorId: PRIVATE_KINDS.has(entry.kind) ? 'unknown' : (entry.user ?? 'unknown'),
        status: 'success',
        resourceType: 'ShortCircuit',
        resourceId: entry.kind,
        details: { isDm: entry.isDirectMessage, durationMs: elapsedSince(entry.messageTs) },
      }),
    )
    .catch((error: unknown) => {
      logger.error('Trace de court-circuit perdue', { kind: entry.kind, error });
    });
}
