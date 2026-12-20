import { sql } from 'drizzle-orm';

import type { DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { readOrMark } from '../../../../../infrastructure/database/read-or-mark';

import { daysQuery, positionsQuery, totalsQuery } from './recruitment-fact-sql';

export async function readSentRows(
  db: DatabaseInstance,
  now: number,
  windowStart: number,
  unreadable: string[],
) {
  const read = <T>(query: ReturnType<typeof sql>) =>
    readOrMark(['sent_interview'], unreadable, () => db.all<T>(query));
  const [totals, positions, days] = await Promise.all([
    read<Record<string, number>>(totalsQuery(now, windowStart)),
    read<{ position: string; total: number }>(positionsQuery(windowStart)),
    read<{ starts_at: number }>(daysQuery(now)),
  ]);
  return { totals, positions, days };
}

export function readSlots(db: DatabaseInstance, windowStart: number, unreadable: string[]) {
  return readOrMark(['interview_slot', 'interview_offer'], unreadable, () =>
    db.all<Record<string, number>>(sql`
      SELECT COUNT(*) AS offered,
        SUM(CASE WHEN s.status = 'booked' THEN 1 ELSE 0 END) AS booked
      FROM interview_slot s JOIN interview_offer o ON o.id = s.offer_id
      WHERE o.created_at >= ${windowStart}
    `),
  );
}

export async function readPendingAndFeedback(
  db: DatabaseInstance,
  windowStart: number,
  unreadable: string[],
) {
  const [pending, feedback] = await Promise.all([
    readOrMark(['pending_interview_email'], unreadable, () =>
      db.all<{ total: number }>(sql`SELECT COUNT(*) AS total FROM pending_interview_email`),
    ),
    readOrMark(['interview_feedback'], unreadable, () =>
      db.all<Record<string, number>>(sql`
        SELECT COUNT(*) AS asked,
          SUM(CASE WHEN status = 'answered' THEN 1 ELSE 0 END) AS answered,
          SUM(CASE WHEN status = 'declined' THEN 1 ELSE 0 END) AS declined
        FROM interview_feedback WHERE asked_at >= ${windowStart}
      `),
    ),
  ]);
  return { pending, feedback };
}
