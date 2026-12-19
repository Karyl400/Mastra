import { prepareAbsenceFollowUp } from '../../../../recruitment/application/services/absence/prepare-absence-follow-up';
import type { EndedInterviewReader } from '../../../../recruitment/domain/ports/ended-interview.reader';
import type { InterviewFeedback } from '../../../../recruitment/domain/ports/interview-feedback.repository';
import { sayAndRemember } from '../conversation-memory';
import type { SlackHandlerInternals } from '../handler-internals';

type Turn = Parameters<typeof sayAndRemember>[1];

function readerOf(self: SlackHandlerInternals): EndedInterviewReader | null {
  const repo = self.pendingEmailRepo as Partial<EndedInterviewReader> | null | undefined;
  return typeof repo?.listStartedBetween === 'function' ? (repo as EndedInterviewReader) : null;
}

export async function proposeFollowUp(
  self: SlackHandlerInternals,
  input: Turn & { user: string; conversationId: string },
  asked: InterviewFeedback,
): Promise<void> {
  const interviews = readerOf(self);
  if (!interviews || !self.pendingEmailRepo) {
    return;
  }
  const requesterEmail = async (id: string) =>
    (await self.getDirectoryRepo()?.findBySlackUserId(id))?.email ?? undefined;
  const deps = { interviews, pending: self.pendingEmailRepo, requesterEmail, now: self.now };
  const ids = { asked, conversationId: input.conversationId, userId: input.user };
  const text = await prepareAbsenceFollowUp(deps, ids);
  if (text) {
    await sayAndRemember(self, { ...input, remember: false }, text);
  }
}
