import { logger } from '../../../../../shared/logger';
import {
  parseInterviewSchedule,
  type InterviewSchedule,
} from '../../../domain/value-objects/interview-schedule';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import type { SentInterviewRepository } from '../../../domain/ports/sent-interview.repository';
import {
  ALREADY_SETTLED_REPLY,
  NOT_YOURS_REPLY,
  type ConfirmOutcome,
  type ConfirmPendingEmailDeps,
} from '../confirm-pending-email';
import { deliver, previousOf } from './reschedule-delivery';
import {
  RESCHEDULE_EXPIRED_REPLY,
  RESCHEDULE_LOST_REPLY,
  renderReschedule,
  rescheduleSentReply,
} from './reschedule-replies';

export interface ConfirmRescheduleDeps extends ConfirmPendingEmailDeps {
  readonly sent?: Pick<SentInterviewRepository, 'forget' | 'findUpcomingByEmail'>;
}

type Taken = { readonly refusal: ConfirmOutcome } | { readonly next: InterviewSchedule };

const refuse = (kind: 'expired' | 'already_settled' | 'not_yours', reply: string): Taken => ({
  refusal: { kind, reply },
});

async function takeReschedule(
  deps: ConfirmRescheduleDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<Taken> {
  if (!clickerUserId || clickerUserId !== pending.requesterUserId) {
    return refuse('not_yours', NOT_YOURS_REPLY);
  }
  const now = (deps.now ?? (() => new Date()))();
  const parsed = parseInterviewSchedule(pending.startsAt, now);
  const taken = await deps.pending.clear(pending.conversationId);
  if (!parsed.ok) {
    return refuse('expired', RESCHEDULE_EXPIRED_REPLY);
  }
  return taken === 0 ? refuse('already_settled', ALREADY_SETTLED_REPLY) : { next: parsed.schedule };
}

async function sendReschedule(
  deps: ConfirmRescheduleDeps,
  pending: PendingInterviewEmail,
  next: InterviewSchedule,
): Promise<ConfirmOutcome> {
  const previous = await previousOf(deps, pending.to, next);
  if (!previous) {
    return { kind: 'failed', reply: RESCHEDULE_LOST_REPLY };
  }
  const failure = await deliver(deps, pending, renderReschedule(pending, previous, next));
  if (failure) {
    return failure;
  }
  await deps.sent?.forget(pending.to, previous.at).catch((error) => {
    logger.warn('Ancienne trace d’entretien non effacée', { error: String(error) });
  });
  return { kind: 'sent', reply: rescheduleSentReply(pending, next.humanReadable) };
}

export async function confirmInterviewReschedule(
  deps: ConfirmRescheduleDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  const taken = await takeReschedule(deps, pending, clickerUserId);
  return 'refusal' in taken ? taken.refusal : sendReschedule(deps, pending, taken.next);
}
