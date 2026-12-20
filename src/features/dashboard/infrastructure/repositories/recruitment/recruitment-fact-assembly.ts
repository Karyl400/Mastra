import {
  RECRUITMENT_HORIZON_DAYS,
  type DayCount,
  type RecruitmentFacts,
} from '../../../domain/recruitment/recruitment-facts';
import { num } from '../dashboard-fact-readers';
import type { readPendingAndFeedback, readSentRows, readSlots } from './recruitment-fact-queries';

const DAY_MS = 24 * 60 * 60 * 1000;

function perDay(now: number, startsAt: readonly number[]): DayCount[] {
  const days: DayCount[] = [];
  for (let offset = 0; offset < RECRUITMENT_HORIZON_DAYS; offset += 1) {
    const from = Math.floor(now / DAY_MS) * DAY_MS + offset * DAY_MS;
    days.push({
      day: new Date(from).toISOString().slice(0, 10),
      count: startsAt.filter((at) => at >= from && at < from + DAY_MS).length,
    });
  }
  return days;
}

type Sent = Awaited<ReturnType<typeof readSentRows>>;
type Rest = Awaited<ReturnType<typeof readPendingAndFeedback>> & {
  slots: Awaited<ReturnType<typeof readSlots>>;
};

function sentPart(at: number, sent: Sent) {
  const t = sent.totals[0] ?? {};
  return {
    upcoming: num(t.upcoming),
    next7Days: num(t.next7),
    sentInWindow: num(t.sent),
    reminderWanted: num(t.wanted),
    reminded: num(t.reminded),
    calendarLinked: num(t.calendar),
    requesters: num(t.requesters),
    topPositions: sent.positions.map((r) => ({
      position: String(r.position),
      count: num(r.total),
    })),
    upcomingPerDay: perDay(
      at,
      sent.days.map((row) => num(row.starts_at)),
    ),
  };
}

function restPart(rest: Rest) {
  const f = rest.feedback[0] ?? {};
  const slots = rest.slots[0] ?? {};
  return {
    slotsOffered: num(slots.offered),
    slotsBooked: num(slots.booked),
    pending: num(rest.pending[0]?.total),
    feedbackAsked: num(f.asked),
    feedbackAnswered: num(f.answered),
    feedbackDeclined: num(f.declined),
  };
}

export function assemble(
  at: number,
  sent: Sent,
  rest: Rest,
  unreadable: string[],
): RecruitmentFacts {
  return { ...sentPart(at, sent), ...restPart(rest), unreadableTables: unreadable };
}
