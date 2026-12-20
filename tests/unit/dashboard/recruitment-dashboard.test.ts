import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleRecruitmentFactsRepository } from '../../../src/features/dashboard/infrastructure/repositories/recruitment/drizzle-recruitment-facts.repository';
import { buildRecruitmentSnapshot } from '../../../src/features/dashboard/domain/recruitment/recruitment-snapshot';
import { RECRUITMENT_METRIC_SPECS } from '../../../src/features/dashboard/domain/recruitment/recruitment-metric-specs';

const NOW = new Date('2026-12-19T12:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let client: Client | null = null;

afterEach(() => {
  client?.close();
  client = null;
});

async function seed(withFeedback = true) {
  client = createClient({ url: ':memory:' });
  await client.execute(
    'CREATE TABLE sent_interview (to_email text NOT NULL, starts_at integer NOT NULL, candidate_name text, position text, location text, sent_at integer NOT NULL, requester_user_id text, reminder_wanted integer, reminded_at integer, calendar_event_id text, PRIMARY KEY (to_email, starts_at))',
  );
  await client.execute(
    'CREATE TABLE pending_interview_email (conversation_id text PRIMARY KEY, requester_user_id text NOT NULL, to_email text NOT NULL, candidate_name text, starts_at text NOT NULL, position text, location text, reply_to text, kind text, reminder integer, attachment_file_id text, attachment_name text, created_at integer NOT NULL)',
  );
  if (withFeedback) {
    await client.execute(
      'CREATE TABLE interview_feedback (id text PRIMARY KEY, requester_user_id text NOT NULL, candidate_name text, position text, starts_at integer NOT NULL, asked_at integer NOT NULL, status text NOT NULL, opinion text, answered_at integer)',
    );
  }
  const ddl = readFileSync('scripts/ddl/interview-booking.sql', 'utf8');
  for (const statement of ddl.split(';').filter((part) => /CREATE/i.test(part))) {
    await client.execute(statement);
  }
  const at = NOW.getTime();
  const offers: [string, number][] = [
    ['o-new', at - DAY],
    ['o-old', at - 60 * DAY],
  ];
  for (const [id, createdAt] of offers) {
    await client.execute({
      sql: 'INSERT INTO interview_offer (id, requester_user_id, created_at, expires_at) VALUES (?,?,?,?)',
      args: [id, 'U1', createdAt, createdAt + 7 * DAY],
    });
  }
  const slots: [string, string, string][] = [
    ['s1', 'o-new', 'booked'],
    ['s2', 'o-new', 'open'],
    ['s3', 'o-new', 'open'],
    ['s4', 'o-old', 'booked'],
  ];
  for (const [id, offer, status] of slots) {
    await client.execute({
      sql: 'INSERT INTO interview_slot (id, offer_id, starts_at, status) VALUES (?,?,?,?)',
      args: [id, offer, at + 3 * DAY, status],
    });
  }
  const rows: [string, number, number, string, number | null, number | null][] = [
    ['a@x.com', at + 2 * DAY, at - DAY, 'U1', 1, null],
    ['b@x.com', at + 10 * DAY, at - 2 * DAY, 'U2', 1, at - DAY],
    ['c@x.com', at - 5 * DAY, at - 40 * DAY, 'U1', null, null],
  ];
  for (const [email, starts, sentAt, who, wanted, reminded] of rows) {
    await client.execute({
      sql: 'INSERT INTO sent_interview (to_email, starts_at, position, sent_at, requester_user_id, reminder_wanted, reminded_at) VALUES (?,?,?,?,?,?,?)',
      args: [email, starts, 'Backend', sentAt, who, wanted, reminded],
    });
  }
  return new DrizzleRecruitmentFactsRepository(() => drizzle(client!, { schema }));
}

describe('tableau de bord du recrutement', () => {
  it('compte les créneaux réservés sur ceux proposés dans la fenêtre', async () => {
    const repo = await seed();
    const facts = await repo.readFacts(NOW);
    expect([facts.slotsBooked, facts.slotsOffered]).toEqual([1, 3]);
    const slots = buildRecruitmentSnapshot(facts).find((m) => m.key === 'recruitment.slots');
    expect(slots?.reading).toEqual({ available: true, value: 33, detail: '1 / 3' });
  });

  it('compte à partir des tables, sans afficher aucun candidat', async () => {
    const repo = await seed();
    const facts = await repo.readFacts(NOW);
    expect(facts).toMatchObject({
      upcoming: 2,
      next7Days: 1,
      sentInWindow: 2,
      reminderWanted: 2,
      reminded: 1,
      requesters: 2,
      pending: 0,
    });
    expect(facts.topPositions).toEqual([{ position: 'Backend', count: 2 }]);
    expect(facts.upcomingPerDay).toHaveLength(14);
    expect(JSON.stringify(facts)).not.toContain('@x.com');
  });

  it('une table illisible ne tue que ses propres mesures', async () => {
    const repo = await seed(false);
    const facts = await repo.readFacts(NOW);
    expect(facts.unreadableTables).toEqual(['interview_feedback']);
    const metrics = buildRecruitmentSnapshot(facts);
    const byKey = Object.fromEntries(metrics.map((m) => [m.key, m.reading]));
    expect(byKey['recruitment.feedbackRate']).toEqual({ available: false, gap: 'read_failed' });
    expect(byKey['recruitment.upcoming']).toMatchObject({ available: true, value: 2 });
  });

  it('une base vide dit « rien encore », jamais 0 %', async () => {
    client = createClient({ url: ':memory:' });
    const repo = new DrizzleRecruitmentFactsRepository(() => drizzle(client!, { schema }));
    const metrics = buildRecruitmentSnapshot(await repo.readFacts(NOW));
    const rate = metrics.find((m) => m.key === 'recruitment.reminderRate');
    expect(rate?.reading.available).toBe(false);
  });

  it('chaque mesure déclare sa source, ou dit pourquoi elle n’en a pas', () => {
    const keys = RECRUITMENT_METRIC_SPECS.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const spec of RECRUITMENT_METRIC_SPECS) {
      if (spec.source.derived) {
        expect(spec.source.from.length).toBeGreaterThan(0);
      } else {
        expect(spec.source.because.length).toBeGreaterThan(20);
        expect(spec.source.wouldTake.length).toBeGreaterThan(20);
      }
    }
    const missing = RECRUITMENT_METRIC_SPECS.filter((m) => !m.source.derived).map((m) => m.key);
    expect(missing).toEqual(
      expect.arrayContaining([
        'recruitment.applications',
        'recruitment.candidateReplies',
        'recruitment.noShows',
      ]),
    );
  });
});
