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
import { googleCalendarFromEnv } from './calendar/google-calendar';
import { loadInterviewAttachment } from './attachment/interview-attachment';
import { confirmPendingEmail, type ConfirmOutcome } from './confirm-pending-email';

export interface SettlePendingDeps extends ConfirmCancellationDeps {
  readonly sent?: Pick<SentInterviewRepository, 'record' | 'forget'>;
}

function sentRecordOf(pending: PendingInterviewEmail, sentAt: Date): SentInterview {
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
  };
}

async function rememberSentInterview(
  deps: SettlePendingDeps,
  pending: PendingInterviewEmail,
): Promise<void> {
  const sentAt = (deps.now ?? (() => new Date()))();
  await deps.sent?.record(sentRecordOf(pending, sentAt)).catch((error) => {
    logger.warn('Trace d’entretien non enregistrée', { error: String(error) });
  });
}

export async function settlePendingEmail(
  deps: SettlePendingDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  if (pending.kind === 'cancel') {
    return confirmInterviewCancellation(deps, pending, clickerUserId);
  }
  const outcome = await confirmPendingEmail(
    { attachment: loadInterviewAttachment, calendar: googleCalendarFromEnv(), ...deps },
    pending,
    clickerUserId,
  );
  if (outcome.kind === 'sent') {
    await rememberSentInterview(deps, pending);
  }
  return outcome;
}
