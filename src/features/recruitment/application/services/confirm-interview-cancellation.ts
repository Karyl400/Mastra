import { textEmailBody } from '../../../notification/domain/services/email-body';
import { logger } from '../../../../shared/logger';
import {
  parseInterviewSchedule,
  type InterviewSchedule,
} from '../../domain/value-objects/interview-schedule';
import type { PendingInterviewEmail } from '../../domain/ports/pending-email.repository';
import type { SentInterviewRepository } from '../../domain/ports/sent-interview.repository';
import {
  ALREADY_SETTLED_REPLY,
  NOT_YOURS_REPLY,
  SEND_FAILED_REPLY,
  type ConfirmOutcome,
  type ConfirmPendingEmailDeps,
} from './confirm-pending-email';
import { dropEvent, eventIdOfTrace } from './calendar/calendar-trace';
import {
  CANCELLATION_EXPIRED_REPLY,
  cancellationSentReply,
  renderCancellation,
} from './cancellation-replies';

export interface ConfirmCancellationDeps extends ConfirmPendingEmailDeps {
  readonly sent?: Pick<SentInterviewRepository, 'forget'> &
    Partial<Pick<SentInterviewRepository, 'findUpcomingByEmail'>>;
}

type Taken = { readonly refusal: ConfirmOutcome } | { readonly schedule: InterviewSchedule };

const EXPIRED: Taken = { refusal: { kind: 'expired', reply: CANCELLATION_EXPIRED_REPLY } };
const SETTLED: Taken = { refusal: { kind: 'already_settled', reply: ALREADY_SETTLED_REPLY } };
const NOT_YOURS: Taken = { refusal: { kind: 'not_yours', reply: NOT_YOURS_REPLY } };

async function takeCancellation(
  deps: ConfirmCancellationDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<Taken> {
  if (!clickerUserId || clickerUserId !== pending.requesterUserId) {
    return NOT_YOURS;
  }
  const now = (deps.now ?? (() => new Date()))();
  const parsed = parseInterviewSchedule(pending.startsAt, now);
  const taken = await deps.pending.clear(pending.conversationId);
  if (!parsed.ok) {
    return EXPIRED;
  }
  return taken === 0 ? SETTLED : { schedule: parsed.schedule };
}

async function forgetTrace(deps: ConfirmCancellationDeps, to: string, at: Date): Promise<void> {
  await deps.sent?.forget(to, at).catch((error) => {
    logger.warn('Trace d’entretien non effacée après annulation', { error: String(error) });
  });
}

async function sendCancellation(
  deps: ConfirmCancellationDeps,
  pending: PendingInterviewEmail,
  schedule: InterviewSchedule,
): Promise<ConfirmOutcome> {
  const email = renderCancellation(pending, schedule);

  try {
    await deps.sendEmail(pending.to, email.subject, textEmailBody(email.body));
  } catch (error) {
    logger.error('Email d’annulation NON envoyé', { error: String(error) });
    await deps.pending.save(pending);
    return { kind: 'failed', reply: SEND_FAILED_REPLY };
  }

  const eventId = await eventIdOfTrace(deps.sent, pending.to, (deps.now ?? (() => new Date()))());
  await forgetTrace(deps, pending.to, schedule.at);
  await dropEvent(deps.calendarEditor, eventId);
  return { kind: 'sent', reply: cancellationSentReply(pending, schedule.humanReadable) };
}

export async function confirmInterviewCancellation(
  deps: ConfirmCancellationDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  const taken = await takeCancellation(deps, pending, clickerUserId);
  return 'refusal' in taken ? taken.refusal : sendCancellation(deps, pending, taken.schedule);
}
