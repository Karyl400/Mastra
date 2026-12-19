import type {
  InterviewFeedback,
  InterviewFeedbackRepository,
} from '../../../domain/ports/interview-feedback.repository';
import { readFeedbackReply } from '../../../domain/services/feedback-opinion';
import { ABSENCE_NOTED_REPLY } from '../absence/absence-replies';
import { FEEDBACK_DECLINED, feedbackThanks } from '../../../domain/services/feedback-texts';

export interface CaptureFeedbackDeps {
  readonly feedback: Pick<InterviewFeedbackRepository, 'findAskedFor' | 'answer'>;
  readonly now?: () => Date;
}

export const ABSENT_OPINION = 'Candidat absent à l’entretien.';

function opinionOf(reading: ReturnType<typeof readFeedbackReply>): string | null {
  if (reading.kind === 'absent') {
    return ABSENT_OPINION;
  }
  return reading.kind === 'opinion' ? reading.text : null;
}

type Captured = { handled: boolean; reply?: string; absentOf?: InterviewFeedback };

function replyFor(
  reading: ReturnType<typeof readFeedbackReply>,
  asked: InterviewFeedback,
): Captured {
  if (reading.kind === 'absent') {
    return { handled: true, reply: ABSENCE_NOTED_REPLY, absentOf: asked };
  }
  const reply =
    reading.kind === 'opinion' ? feedbackThanks(asked.candidateName) : FEEDBACK_DECLINED;
  return { handled: true, reply };
}

export async function captureInterviewFeedback(
  deps: CaptureFeedbackDeps,
  input: { userId: string; text: string },
): Promise<Captured> {
  const reading = readFeedbackReply(input.text);
  if (reading.kind === 'unrelated') {
    return { handled: false };
  }
  const asked = await deps.feedback.findAskedFor(input.userId);
  const opinion = opinionOf(reading);
  const status = opinion === null ? 'declined' : 'answered';
  const at = deps.now?.() ?? new Date();
  if (!asked || (await deps.feedback.answer(asked.id, status, opinion, at)) === 0) {
    return { handled: false };
  }
  return replyFor(reading, asked);
}
