import type { ApprovalContext, ApprovalStatus } from 'eve/tools/approval';

import { parseInterviewSchedule } from '../../../../vendor/src/features/recruitment/domain/value-objects/interview-schedule';
import { isManagerPerson, requesterFor } from '../../../../shared/people';
import type { InterviewInput } from './interview-input';
import { checkLocationStrict } from './location-guard';
import { REFUSALS } from './refusals';

export function decideInterviewCall(
  input: Partial<InterviewInput> | undefined,
  principalId: string | undefined,
  now: Date,
): ApprovalStatus {
  if (!isManagerPerson(requesterFor(principalId)))
    return { type: 'denied', reason: REFUSALS.forbidden };
  if (!input?.candidateEmail || !input.startsAt)
    return { type: 'denied', reason: REFUSALS.incomplete };
  const parsed = parseInterviewSchedule(input.startsAt, now);
  if (!parsed.ok) return { type: 'denied', reason: REFUSALS[parsed.reason] };
  if (!checkLocationStrict(input.location).ok) {
    return { type: 'denied', reason: REFUSALS.link_domain_not_allowed };
  }
  return 'user-approval';
}

export function interviewApprovalPolicy(ctx: ApprovalContext<InterviewInput>): ApprovalStatus {
  const input = ctx.toolInput as Partial<InterviewInput> | undefined;
  return decideInterviewCall(input, ctx.session.auth.current?.principalId, new Date());
}
