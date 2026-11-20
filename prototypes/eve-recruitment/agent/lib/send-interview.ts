import {
  buildInterviewEmail,
  checkInterviewLocation,
} from '../../../../src/features/recruitment/domain/services/interview-email';
import { parseInterviewSchedule } from '../../../../src/features/recruitment/domain/value-objects/interview-schedule';
import type { InterviewInput } from './interview-input';
import { captureEmail } from './mail-capture';
import { ALREADY_SENT_HINT, REFUSALS } from './refusals';
import { claimRun, runKey } from './run-guard';

export type InterviewOutcome =
  | { status: 'sent'; recipient: string; whenLabel: string }
  | { status: 'refused'; reason: string; hint: string };

export async function sendInterview(
  input: InterviewInput,
  run: { sessionId: string; turnId: string },
  now: Date = new Date(),
): Promise<InterviewOutcome> {
  const parsed = parseInterviewSchedule(input.startsAt, now);
  if (!parsed.ok)
    return { status: 'refused', reason: parsed.reason, hint: REFUSALS[parsed.reason] };
  if (!checkInterviewLocation(input.location).ok) {
    return {
      status: 'refused',
      reason: 'link_domain_not_allowed',
      hint: REFUSALS.link_domain_not_allowed,
    };
  }
  if (!claimRun(runKey(run.sessionId, run.turnId))) {
    return { status: 'refused', reason: 'already_sent', hint: ALREADY_SENT_HINT };
  }
  const { candidateName, position, location } = input;
  const email = buildInterviewEmail({
    candidateName,
    schedule: parsed.schedule,
    position,
    location,
  });
  await captureEmail({ to: input.candidateEmail, ...email, capturedAt: now.toISOString() });
  return {
    status: 'sent',
    recipient: input.candidateEmail,
    whenLabel: parsed.schedule.humanReadable,
  };
}
