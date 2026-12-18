import {
  DISPLAY_TIMEZONE,
  frenchFullLabel,
  frenchShortLabel,
} from '../../../../shared/french-datetime';
import { resolveLocalStart } from './interview-local-start';

export const INTERVIEW_TIMEZONE = DISPLAY_TIMEZONE;

export const MAX_INTERVIEW_HORIZON_MS = 365 * 24 * 60 * 60 * 1000;

const OFFSET_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export type InterviewScheduleError = 'invalid_date' | 'date_in_past' | 'date_too_far';

export interface InterviewSchedule {
  readonly at: Date;
  readonly humanReadable: string;
  readonly shortLabel: string;
}

function resolveStart(
  text: string,
  now: Date,
): { ok: true; at: Date } | { ok: false; reason: InterviewScheduleError } {
  const trimmed = text.trim();
  if (OFFSET_SUFFIX.test(trimmed)) {
    const at = new Date(trimmed);
    return Number.isNaN(at.getTime()) ? { ok: false, reason: 'invalid_date' } : { ok: true, at };
  }
  return resolveLocalStart(trimmed, now, INTERVIEW_TIMEZONE);
}

export function parseInterviewSchedule(
  isoDateTime: string,
  now: Date,
): { ok: true; schedule: InterviewSchedule } | { ok: false; reason: InterviewScheduleError } {
  const start = resolveStart(isoDateTime, now);
  if (!start.ok) {
    return start;
  }
  const at = start.at;

  if (at.getTime() <= now.getTime()) {
    return { ok: false, reason: 'date_in_past' };
  }

  if (at.getTime() - now.getTime() > MAX_INTERVIEW_HORIZON_MS) {
    return { ok: false, reason: 'date_too_far' };
  }

  return {
    ok: true,
    schedule: {
      at,
      humanReadable: frenchFullLabel(at, INTERVIEW_TIMEZONE),
      shortLabel: frenchShortLabel(at, INTERVIEW_TIMEZONE),
    },
  };
}
