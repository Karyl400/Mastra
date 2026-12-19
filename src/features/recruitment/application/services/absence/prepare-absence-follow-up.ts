import { frenchDayLabel } from '../../../../../shared/french-datetime';
import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type { InterviewFeedback } from '../../../domain/ports/interview-feedback.repository';
import type { PendingInterviewEmailRepository } from '../../../domain/ports/pending-email.repository';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { buildAbsenceEmail } from '../../../domain/services/absence/absence-email';
import { feedbackIdOf } from '../../../domain/services/feedback-id';
import { absenceConfirmText } from './absence-replies';

export interface AbsenceFollowUpDeps {
  readonly interviews: Pick<EndedInterviewReader, 'listStartedBetween'>;
  readonly pending: Pick<PendingInterviewEmailRepository, 'save'>;
  readonly requesterEmail: (userId: string) => Promise<string | undefined>;
  readonly now?: () => Date;
}

async function interviewOf(deps: AbsenceFollowUpDeps, asked: InterviewFeedback) {
  const at = asked.startsAt.getTime();
  const near = await deps.interviews.listStartedBetween(new Date(at), new Date(at + 1));
  return near.find((one) => feedbackIdOf(one.to, one.startsAt) === asked.id) ?? null;
}

function pendingOf(
  found: SentInterview,
  input: AbsenceInput,
  replyTo: string | undefined,
  now: Date,
) {
  return {
    conversationId: input.conversationId,
    requesterUserId: input.userId,
    to: found.to,
    candidateName: found.candidateName ?? null,
    startsAt: found.startsAt.toISOString(),
    position: found.position ?? null,
    location: found.location ?? null,
    replyTo: replyTo ?? null,
    kind: 'followup' as const,
    reminder: false,
    createdAt: now,
  };
}

export interface AbsenceInput {
  readonly asked: InterviewFeedback;
  readonly conversationId: string;
  readonly userId: string;
}

export async function prepareAbsenceFollowUp(
  deps: AbsenceFollowUpDeps,
  input: AbsenceInput,
): Promise<string | null> {
  const found = await interviewOf(deps, input.asked);
  if (!found) {
    return null;
  }
  const replyTo = await deps.requesterEmail(input.userId);
  const pending = pendingOf(found, input, replyTo, deps.now?.() ?? new Date());
  const email = buildAbsenceEmail({
    candidateName: pending.candidateName ?? undefined,
    missedDayLabel: frenchDayLabel(found.startsAt),
    replyTo,
  });
  await deps.pending.save(pending);
  return absenceConfirmText(pending, email);
}
