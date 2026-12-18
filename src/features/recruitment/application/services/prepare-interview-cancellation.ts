import { logger } from '../../../../shared/logger';
import { deriveConversationId } from '../../../conversation/domain/value-objects/conversation-id';
import { buildCancellationEmail } from '../../domain/services/cancellation-email';
import { parseInterviewSchedule } from '../../domain/value-objects/interview-schedule';
import type { PendingInterviewEmailRepository } from '../../domain/ports/pending-email.repository';
import type { SentInterviewRepository } from '../../domain/ports/sent-interview.repository';
import { cancellationConfirmText } from './cancellation-replies';

export interface PrepareCancellationDeps {
  readonly sent: Pick<SentInterviewRepository, 'findUpcomingByEmail'>;
  readonly pending: Pick<PendingInterviewEmailRepository, 'save' | 'clear'>;
  readonly chat: { sendText(channelId: string, text: string): Promise<unknown> };
  readonly now: () => Date;
}

export interface CancellationRequest {
  readonly to: string;
  readonly replyTo: string | undefined;
  readonly channel: string;
  readonly threadTs: string | undefined;
  readonly userId: string;
}

export type PreparedCancellation =
  | { readonly ok: true; readonly whenLabel: string }
  | { readonly ok: false; readonly reason: 'not_found' | 'post_failed' };

async function lookUp(deps: PrepareCancellationDeps, to: string) {
  const now = deps.now();
  const found = await deps.sent.findUpcomingByEmail(to, now);
  const parsed = found ? parseInterviewSchedule(found.startsAt.toISOString(), now) : null;
  return found && parsed?.ok ? { found, schedule: parsed.schedule, now } : null;
}

type Target = NonNullable<Awaited<ReturnType<typeof lookUp>>>;

async function savePending(
  deps: PrepareCancellationDeps,
  request: CancellationRequest,
  target: Target,
): Promise<void> {
  const { found, schedule, now } = target;
  await deps.pending.save({
    conversationId: deriveConversationId(request),
    requesterUserId: request.userId,
    to: found.to,
    candidateName: found.candidateName ?? null,
    startsAt: schedule.at.toISOString(),
    position: found.position ?? null,
    location: found.location ?? null,
    replyTo: request.replyTo ?? null,
    kind: 'cancel',
    createdAt: now,
  });
}

async function saveAndShow(
  deps: PrepareCancellationDeps,
  request: CancellationRequest,
  target: Target,
): Promise<void> {
  const { found, schedule } = target;
  const candidateName = found.candidateName ?? undefined;
  const email = buildCancellationEmail({ candidateName, schedule, replyTo: request.replyTo });
  await savePending(deps, request, target);
  const text = cancellationConfirmText({
    to: found.to,
    candidateName,
    whenLabel: schedule.humanReadable,
    ...email,
  });
  await deps.chat.sendText(request.channel, text);
}

export async function prepareInterviewCancellation(
  deps: PrepareCancellationDeps,
  request: CancellationRequest,
): Promise<PreparedCancellation> {
  const target = await lookUp(deps, request.to);
  if (!target) {
    return { ok: false, reason: 'not_found' };
  }
  try {
    await saveAndShow(deps, request, target);
  } catch (error) {
    logger.error('Confirmation d’annulation non affichée', { error: String(error) });
    const conversationId = deriveConversationId(request);
    await deps.pending.clear(conversationId).catch(() => 0);
    return { ok: false, reason: 'post_failed' };
  }
  return { ok: true, whenLabel: target.schedule.humanReadable };
}
