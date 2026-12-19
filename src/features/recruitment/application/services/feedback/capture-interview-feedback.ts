import type { InterviewFeedbackRepository } from '../../../domain/ports/interview-feedback.repository';
import { readFeedbackReply } from '../../../domain/services/feedback-opinion';
import { FEEDBACK_DECLINED, feedbackThanks } from '../../../domain/services/feedback-texts';

export interface CaptureFeedbackDeps {
  readonly feedback: Pick<InterviewFeedbackRepository, 'findAskedFor' | 'answer'>;
  readonly now?: () => Date;
}

export async function captureInterviewFeedback(
  deps: CaptureFeedbackDeps,
  input: { userId: string; text: string },
): Promise<{ handled: boolean; reply?: string }> {
  const reading = readFeedbackReply(input.text);
  if (reading.kind === 'unrelated') {
    return { handled: false };
  }
  const asked = await deps.feedback.findAskedFor(input.userId);
  const opinion = reading.kind === 'opinion' ? reading.text : null;
  const status = opinion === null ? 'declined' : 'answered';
  const at = deps.now?.() ?? new Date();
  if (!asked || (await deps.feedback.answer(asked.id, status, opinion, at)) === 0) {
    return { handled: false };
  }
  const thanks = feedbackThanks(asked.candidateName);
  return { handled: true, reply: opinion === null ? FEEDBACK_DECLINED : thanks };
}
