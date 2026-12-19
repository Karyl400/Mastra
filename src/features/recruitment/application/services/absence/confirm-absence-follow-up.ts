import { logger } from '../../../../../shared/logger';
import { textEmailBody } from '../../../../notification/domain/services/email-body';
import { frenchDayLabel } from '../../../../../shared/french-datetime';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import { buildAbsenceEmail } from '../../../domain/services/absence/absence-email';
import {
  ALREADY_SETTLED_REPLY,
  NOT_YOURS_REPLY,
  SEND_FAILED_REPLY,
  type ConfirmOutcome,
  type ConfirmPendingEmailDeps,
} from '../confirm-pending-email';
import { absenceSentReply } from './absence-replies';

async function send(
  deps: ConfirmPendingEmailDeps,
  pending: PendingInterviewEmail,
): Promise<ConfirmOutcome> {
  const email = buildAbsenceEmail({
    candidateName: pending.candidateName ?? undefined,
    missedDayLabel: frenchDayLabel(new Date(pending.startsAt)),
    replyTo: pending.replyTo ?? undefined,
  });
  try {
    await deps.sendEmail(pending.to, email.subject, textEmailBody(email.body));
    return { kind: 'sent', reply: absenceSentReply(pending) };
  } catch (error) {
    logger.error('Message de reprise de contact NON envoyé', { error: String(error) });
    await deps.pending.save(pending);
    return { kind: 'failed', reply: SEND_FAILED_REPLY };
  }
}

export async function confirmAbsenceFollowUp(
  deps: ConfirmPendingEmailDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  if (!clickerUserId || clickerUserId !== pending.requesterUserId) {
    return { kind: 'not_yours', reply: NOT_YOURS_REPLY };
  }
  const taken = await deps.pending.clear(pending.conversationId);
  return taken === 0
    ? { kind: 'already_settled', reply: ALREADY_SETTLED_REPLY }
    : send(deps, pending);
}
