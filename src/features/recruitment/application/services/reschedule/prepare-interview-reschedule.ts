import { logger } from '../../../../../shared/logger';
import { deriveConversationId } from '../../../../conversation/domain/value-objects/conversation-id';
import type { InterviewScheduleError } from '../../../domain/value-objects/interview-schedule';
import type {
  PendingInterviewEmail,
  PendingInterviewEmailRepository,
} from '../../../domain/ports/pending-email.repository';
import type { SentInterviewRepository } from '../../../domain/ports/sent-interview.repository';
import { lookUpReschedule, type RescheduleTarget } from './reschedule-lookup';
import { renderReschedule, rescheduleConfirmText } from './reschedule-replies';

export interface PrepareRescheduleDeps {
  readonly sent: Pick<SentInterviewRepository, 'findUpcomingByEmail'>;
  readonly pending: Pick<PendingInterviewEmailRepository, 'save' | 'clear'>;
  readonly chat: { sendText(channelId: string, text: string): Promise<unknown> };
  readonly now: () => Date;
}

export interface RescheduleRequest {
  readonly to: string;
  readonly startsAt: string;
  readonly replyTo: string | undefined;
  readonly channel: string;
  readonly threadTs: string | undefined;
  readonly userId: string;
}

export type PreparedReschedule =
  | { readonly ok: true; readonly whenLabel: string }
  | {
      readonly ok: false;
      readonly reason: 'not_found' | 'same_date' | 'post_failed' | InterviewScheduleError;
    };

function pendingOf(request: RescheduleRequest, target: RescheduleTarget): PendingInterviewEmail {
  const { found, next, now } = target;
  return {
    conversationId: deriveConversationId(request),
    requesterUserId: request.userId,
    to: found.to,
    candidateName: found.candidateName ?? null,
    startsAt: next.at.toISOString(),
    position: found.position ?? null,
    location: found.location ?? null,
    replyTo: request.replyTo ?? null,
    kind: 'reschedule',
    reminder: found.reminderWanted ?? true,
    createdAt: now,
  };
}

async function saveAndShow(
  deps: PrepareRescheduleDeps,
  request: RescheduleRequest,
  target: RescheduleTarget,
): Promise<void> {
  const pending = pendingOf(request, target);
  await deps.pending.save(pending);
  const { previous, next } = target;
  const text = rescheduleConfirmText({
    pending,
    ...renderReschedule(pending, previous, next),
    previousLabel: previous.humanReadable,
    nextLabel: next.humanReadable,
  });
  await deps.chat.sendText(request.channel, text);
}

export async function prepareInterviewReschedule(
  deps: PrepareRescheduleDeps,
  request: RescheduleRequest,
): Promise<PreparedReschedule> {
  const target = await lookUpReschedule(deps.sent, { ...request, now: deps.now() });
  if (!('found' in target)) {
    return { ok: false, reason: target.reason };
  }
  try {
    await saveAndShow(deps, request, target);
  } catch (error) {
    logger.error('Confirmation de déplacement non affichée', { error: String(error) });
    await deps.pending.clear(deriveConversationId(request)).catch(() => 0);
    return { ok: false, reason: 'post_failed' };
  }
  return { ok: true, whenLabel: target.next.humanReadable };
}
