import { isManagerPerson, requesterFor } from '../../../../shared/people';
import { buildInterviewEmail } from '../../../../vendor/src/features/recruitment/domain/services/interview-email';
import {
  parseInterviewSchedule,
  type InterviewSchedule,
} from '../../../../vendor/src/features/recruitment/domain/value-objects/interview-schedule';
import type { InterviewInput } from './interview-input';
import { checkLocationStrict } from './location-guard';
import { captureEmail } from './mail-capture';
import { ALREADY_SENT_HINT, REFUSALS } from './refusals';
import { claimRun, releaseRun, runKey } from '../../../../shared/run-guard';

export type InterviewOutcome =
  | { status: 'sent'; recipient: string; whenLabel: string }
  | { status: 'refused'; reason: string; hint: string };

type PreSend = { ok: true; schedule: InterviewSchedule } | { ok: false; outcome: InterviewOutcome };

function checkBeforeSend(input: InterviewInput, now: Date): PreSend {
  const parsed = parseInterviewSchedule(input.startsAt, now);
  if (!parsed.ok) {
    const reason = parsed.reason;
    return { ok: false, outcome: { status: 'refused', reason, hint: REFUSALS[reason] } };
  }
  if (!checkLocationStrict(input.location).ok) {
    const reason = 'link_domain_not_allowed';
    return { ok: false, outcome: { status: 'refused', reason, hint: REFUSALS[reason] } };
  }
  return { ok: true, schedule: parsed.schedule };
}

async function deliver(
  input: InterviewInput,
  schedule: InterviewSchedule,
  now: Date,
): Promise<InterviewOutcome> {
  const { candidateName, position, location } = input;
  const email = buildInterviewEmail({ candidateName, schedule, position, location });
  await captureEmail({ to: input.candidateEmail, ...email, capturedAt: now.toISOString() });
  return { status: 'sent', recipient: input.candidateEmail, whenLabel: schedule.humanReadable };
}

export async function sendInterview(
  input: InterviewInput,
  run: { sessionId: string; callId: string; principalId?: string },
  now: Date = new Date(),
): Promise<InterviewOutcome> {
  if (!isManagerPerson(requesterFor(run.principalId))) {
    return { status: 'refused', reason: 'forbidden', hint: REFUSALS.forbidden };
  }
  const checked = checkBeforeSend(input, now);
  if (!checked.ok) return checked.outcome;
  const key = runKey(run.sessionId, run.callId);
  if (!claimRun(key)) {
    return { status: 'refused', reason: 'already_sent', hint: ALREADY_SENT_HINT };
  }
  try {
    return await deliver(input, checked.schedule, now);
  } catch (error) {
    releaseRun(key);
    throw error;
  }
}
