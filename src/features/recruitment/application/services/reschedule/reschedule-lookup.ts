import {
  parseInterviewSchedule,
  type InterviewSchedule,
  type InterviewScheduleError,
} from '../../../domain/value-objects/interview-schedule';
import type {
  SentInterview,
  SentInterviewRepository,
} from '../../../domain/ports/sent-interview.repository';

export type LookupFailure = {
  readonly reason: 'not_found' | 'same_date' | InterviewScheduleError;
};

export type RescheduleTarget = {
  readonly found: SentInterview;
  readonly previous: InterviewSchedule;
  readonly next: InterviewSchedule;
  readonly now: Date;
};

export async function lookUpReschedule(
  sent: Pick<SentInterviewRepository, 'findUpcomingByEmail'>,
  input: { readonly to: string; readonly startsAt: string; readonly now: Date },
): Promise<LookupFailure | RescheduleTarget> {
  const { now } = input;
  const found = await sent.findUpcomingByEmail(input.to, now);
  const previous = found ? parseInterviewSchedule(found.startsAt.toISOString(), now) : null;
  if (!found || !previous?.ok) {
    return { reason: 'not_found' };
  }
  const next = parseInterviewSchedule(input.startsAt, now);
  if (!next.ok) {
    return { reason: next.reason };
  }
  const same = next.schedule.at.getTime() === previous.schedule.at.getTime();
  return same
    ? { reason: 'same_date' }
    : { found, previous: previous.schedule, next: next.schedule, now };
}
