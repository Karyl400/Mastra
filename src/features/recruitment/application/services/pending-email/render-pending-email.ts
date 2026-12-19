import { textEmailBody } from '../../../../notification/domain/services/email-body';
import { logger } from '../../../../../shared/logger';
import { buildInterviewEmail } from '../../../domain/services/interview-email';
import { createCalendarEvent, type InterviewCalendar } from '../calendar/google-calendar';
import type { InterviewAttachment } from '../attachment/interview-attachment';
import {
  SEND_FAILED_REPLY,
  expiredReply,
  type ConfirmOutcome,
  type ConfirmPendingEmailDeps,
} from '../confirm-pending-email';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import type { InterviewSchedule } from '../../../domain/value-objects/interview-schedule';

export async function renderPendingEmail(
  pending: PendingInterviewEmail,
  schedule: InterviewSchedule,
  calendar?: InterviewCalendar,
) {
  const { meetLink, eventId } = await createCalendarEvent(calendar, {
    title: `Entretien — ${pending.candidateName ?? pending.to}`,
    startsAt: schedule.at,
    attendees: [pending.to, ...(pending.replyTo ? [pending.replyTo] : [])],
  });
  const email = buildInterviewEmail({
    candidateName: pending.candidateName ?? undefined,
    schedule,
    position: pending.position ?? undefined,
    location: pending.location ?? meetLink,
    replyTo: pending.replyTo ?? undefined,
  });
  return { email, eventId };
}

export function logInterviewSent(
  pending: PendingInterviewEmail,
  schedule: InterviewSchedule,
): void {
  logger.info('Invitation d’entretien envoyée', {
    recipientDomain: pending.to.split('@')[1] ?? 'inconnu',
    when: schedule.at.toISOString(),
    hasPosition: Boolean(pending.position),
    hasLocation: Boolean(pending.location),
  });
}

export async function sendInvite(
  deps: ConfirmPendingEmailDeps,
  pending: PendingInterviewEmail,
  email: { readonly subject: string; readonly body: string },
  files: InterviewAttachment[] | undefined,
): Promise<ConfirmOutcome | null> {
  try {
    await deps.sendEmail(pending.to, email.subject, textEmailBody(email.body), files);
    return null;
  } catch (error) {
    logger.error('Email d’entretien NON envoyé', { error: String(error) });
    await deps.pending.save(pending);
    return { kind: 'failed', reply: SEND_FAILED_REPLY };
  }
}

export async function expireInvite(
  deps: ConfirmPendingEmailDeps,
  pending: PendingInterviewEmail,
  reason: string,
): Promise<ConfirmOutcome> {
  logger.warn('Envoi d’entretien refusé — date invalide au moment du oui', { reason });
  await deps.pending.clear(pending.conversationId);
  return { kind: 'expired', reply: expiredReply() };
}
