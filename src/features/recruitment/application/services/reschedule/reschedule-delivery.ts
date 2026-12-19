import { textEmailBody } from '../../../../notification/domain/services/email-body';
import { eventIdOfTrace, moveEvent } from '../calendar/calendar-trace';
import { logger } from '../../../../../shared/logger';
import {
  parseInterviewSchedule,
  type InterviewSchedule,
} from '../../../domain/value-objects/interview-schedule';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import { SEND_FAILED_REPLY, type ConfirmOutcome } from '../confirm-pending-email';
import type { ConfirmRescheduleDeps } from './confirm-interview-reschedule';

export async function previousOf(deps: ConfirmRescheduleDeps, to: string, next: InterviewSchedule) {
  const now = (deps.now ?? (() => new Date()))();
  const found = await deps.sent?.findUpcomingByEmail(to, now).catch(() => null);
  const parsed = found ? parseInterviewSchedule(found.startsAt.toISOString(), now) : null;
  const same = parsed?.ok && parsed.schedule.at.getTime() === next.at.getTime();
  return parsed?.ok && !same ? parsed.schedule : null;
}

export async function deliver(
  deps: ConfirmRescheduleDeps,
  pending: PendingInterviewEmail,
  email: { readonly subject: string; readonly body: string },
): Promise<ConfirmOutcome | null> {
  try {
    await deps.sendEmail(pending.to, email.subject, textEmailBody(email.body));
    return null;
  } catch (error) {
    logger.error('Email de déplacement NON envoyé', { error: String(error) });
    await deps.pending.save(pending);
    return { kind: 'failed', reply: SEND_FAILED_REPLY };
  }
}

export async function settleTrace(
  deps: ConfirmRescheduleDeps,
  to: string,
  previous: InterviewSchedule,
  next: InterviewSchedule,
): Promise<string | undefined> {
  const eventId = await eventIdOfTrace(deps.sent, to, (deps.now ?? (() => new Date()))());
  await deps.sent?.forget(to, previous.at).catch((error) => {
    logger.warn('Ancienne trace d’entretien non effacée', { error: String(error) });
  });
  await moveEvent(deps.calendarEditor, eventId, next.at);
  return eventId;
}
