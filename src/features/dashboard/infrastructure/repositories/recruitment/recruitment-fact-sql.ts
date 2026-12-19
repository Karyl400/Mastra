import { sql } from 'drizzle-orm';

const DAY_MS = 24 * 60 * 60 * 1000;

export const totalsQuery = (now: number, windowStart: number) => sql`
  SELECT
    SUM(CASE WHEN starts_at > ${now} THEN 1 ELSE 0 END) AS upcoming,
    SUM(CASE WHEN starts_at > ${now} AND starts_at <= ${now + 7 * DAY_MS} THEN 1 ELSE 0 END) AS next7,
    SUM(CASE WHEN sent_at >= ${windowStart} THEN 1 ELSE 0 END) AS sent,
    SUM(CASE WHEN sent_at >= ${windowStart} AND reminder_wanted = 1 THEN 1 ELSE 0 END) AS wanted,
    SUM(CASE WHEN sent_at >= ${windowStart} AND reminder_wanted = 1 AND reminded_at IS NOT NULL THEN 1 ELSE 0 END) AS reminded,
    SUM(CASE WHEN sent_at >= ${windowStart} AND calendar_event_id IS NOT NULL THEN 1 ELSE 0 END) AS calendar,
    COUNT(DISTINCT CASE WHEN sent_at >= ${windowStart} THEN requester_user_id END) AS requesters
  FROM sent_interview
`;

export const positionsQuery = (windowStart: number) => sql`
  SELECT position, COUNT(*) AS total FROM sent_interview
  WHERE sent_at >= ${windowStart} AND position IS NOT NULL AND position <> ''
  GROUP BY position ORDER BY total DESC, position LIMIT 5
`;

export const daysQuery = (now: number) => sql`
  SELECT starts_at FROM sent_interview
  WHERE starts_at > ${now} AND starts_at <= ${now + 14 * DAY_MS} LIMIT 500
`;
