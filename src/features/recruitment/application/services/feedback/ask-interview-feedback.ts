import { logger } from '../../../../../shared/logger';
import type { EndedInterviewReader } from '../../../domain/ports/ended-interview.reader';
import type { InterviewFeedbackRepository } from '../../../domain/ports/interview-feedback.repository';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { feedbackIdOf } from '../../../domain/services/feedback-id';
import { feedbackAsk } from '../../../domain/services/feedback-texts';
import { localDayKey } from '../../../domain/value-objects/local-day';

const DAY_MS = 24 * 60 * 60 * 1000;
export const FEEDBACK_ASK_WINDOW_DAYS = 7;

export interface AskFeedbackDeps {
  readonly interviews: EndedInterviewReader;
  readonly feedback: Pick<InterviewFeedbackRepository, 'claim' | 'release'>;
  readonly sendDirectMessage: (userId: string, text: string) => Promise<void>;
  readonly now?: () => Date;
}

export interface AskFeedbackReport {
  readonly asked: number;
  readonly failed: number;
  readonly skipped: number;
}

function claimOf(interview: SentInterview, now: Date) {
  return {
    id: feedbackIdOf(interview.to, interview.startsAt),
    requesterUserId: interview.requesterUserId ?? '',
    candidateName: interview.candidateName ?? null,
    position: interview.position ?? null,
    startsAt: interview.startsAt,
    askedAt: now,
  };
}

async function deliver(deps: AskFeedbackDeps, claim: ReturnType<typeof claimOf>) {
  try {
    await deps.sendDirectMessage(
      claim.requesterUserId,
      feedbackAsk(claim.candidateName, claim.position),
    );
    return 'asked';
  } catch (error) {
    logger.error('Relance d’avis non envoyée — la prise est rendue', { error: String(error) });
    await deps.feedback.release(claim.id);
    return 'failed';
  }
}

async function askOne(deps: AskFeedbackDeps, interview: SentInterview, now: Date) {
  const claim = claimOf(interview, now);
  return (await deps.feedback.claim(claim)) ? deliver(deps, claim) : 'skipped';
}

export async function askInterviewFeedback(deps: AskFeedbackDeps): Promise<AskFeedbackReport> {
  const now = deps.now?.() ?? new Date();
  const from = new Date(now.getTime() - FEEDBACK_ASK_WINDOW_DAYS * DAY_MS);
  const today = localDayKey(now);
  const ended = (await deps.interviews.listStartedBetween(from, now)).filter(
    (interview) => localDayKey(interview.startsAt) < today,
  );
  const report = { asked: 0, failed: 0, skipped: 0 };
  for (const interview of ended) {
    report[await askOne(deps, interview, now)] += 1;
  }
  return report;
}
