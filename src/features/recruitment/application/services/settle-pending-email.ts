import { logger } from '../../../../shared/logger';
import type { PendingInterviewEmail } from '../../domain/ports/pending-email.repository';
import type {
  SentInterview,
  SentInterviewRepository,
} from '../../domain/ports/sent-interview.repository';
import {
  confirmInterviewCancellation,
  type ConfirmCancellationDeps,
} from './confirm-interview-cancellation';
import {
  confirmInterviewReschedule,
  type ConfirmRescheduleDeps,
} from './reschedule/confirm-interview-reschedule';
import { confirmAbsenceFollowUp } from './absence/confirm-absence-follow-up';
import { googleCalendarFromEnv } from './calendar/google-calendar';
import { googleCalendarEditorFromEnv } from './calendar/google-calendar-editor';
import { chooseAttachment, type SlackFileAttachmentLoader } from './attachment/choose-attachment';
import { confirmPendingEmail, type ConfirmOutcome } from './confirm-pending-email';

export interface SettlePendingDeps extends ConfirmCancellationDeps, ConfirmRescheduleDeps {
  readonly sent?: Pick<SentInterviewRepository, 'record' | 'forget' | 'findUpcomingByEmail'>;
  readonly slackFile?: SlackFileAttachmentLoader;
}

function sentRecordOf(
  pending: PendingInterviewEmail,
  sentAt: Date,
  calendarEventId: string | undefined,
): SentInterview {
  const { to, candidateName, position, location, requesterUserId } = pending;
  const startsAt = new Date(pending.startsAt);
  const reminderWanted = pending.reminder === true;
  return {
    to,
    candidateName,
    startsAt,
    position,
    location,
    sentAt,
    requesterUserId,
    reminderWanted,
    calendarEventId: calendarEventId ?? null,
  };
}

async function rememberSentInterview(
  deps: SettlePendingDeps,
  pending: PendingInterviewEmail,
  calendarEventId: string | undefined,
): Promise<void> {
  const sentAt = (deps.now ?? (() => new Date()))();
  await deps.sent?.record(sentRecordOf(pending, sentAt, calendarEventId)).catch((error) => {
    logger.warn('Trace d’entretien non enregistrée', { error: String(error) });
  });
}

function confirmInvite(
  deps: SettlePendingDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  if (pending.kind === 'reschedule') {
    return confirmInterviewReschedule(deps, pending, clickerUserId);
  }
  const wired = {
    attachment: chooseAttachment(deps.slackFile),
    calendar: googleCalendarFromEnv(),
    ...deps,
  };
  return confirmPendingEmail(wired, pending, clickerUserId);
}

export async function settlePendingEmail(
  base: SettlePendingDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  const deps = { calendarEditor: googleCalendarEditorFromEnv(), ...base };
  if (pending.kind === 'cancel') {
    return confirmInterviewCancellation(deps, pending, clickerUserId);
  }
  if (pending.kind === 'followup') {
    return confirmAbsenceFollowUp(deps, pending, clickerUserId);
  }
  const outcome = await confirmInvite(deps, pending, clickerUserId);
  if (outcome.kind === 'sent') {
    await rememberSentInterview(deps, pending, outcome.calendarEventId);
  }
  return outcome;
}
