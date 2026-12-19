import { describe, it, expect, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/drizzle-interview-ledger';
import { InMemoryInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-ledger';
import type { EndedInterviewReader } from '../../../src/features/recruitment/domain/ports/ended-interview.reader';
import type { SentInterviewRepository } from '../../../src/features/recruitment/domain/ports/sent-interview.repository';

type Ledger = SentInterviewRepository & EndedInterviewReader;
let client: Client | null = null;

async function makeDrizzle(): Promise<Ledger> {
  client = createClient({ url: ':memory:' });
  await client.execute(
    'CREATE TABLE "sent_interview" ("to_email" text NOT NULL, "starts_at" integer NOT NULL, "candidate_name" text, "position" text, "location" text, "sent_at" integer NOT NULL, "requester_user_id" text, "reminder_wanted" integer, "reminded_at" integer, "calendar_event_id" text, PRIMARY KEY ("to_email", "starts_at"))',
  );
  return new DrizzleInterviewLedger(() => drizzle(client!, { schema }));
}

afterEach(() => {
  client?.close();
  client = null;
});

const SENT = new Date('2026-09-01T08:00:00.000Z');
const row = (to: string, startsAt: string, requesterUserId?: string) => ({
  to,
  startsAt: new Date(startsAt),
  sentAt: SENT,
  candidateName: 'Jean',
  requesterUserId,
});

describe.each([
  ['en mémoire', async (): Promise<Ledger> => new InMemoryInterviewLedger()],
  ['Drizzle (vraie base libsql)', makeDrizzle],
])('EndedInterviewReader — %s', (_name, make) => {
  it('rend les entretiens de la fenêtre qui ont un demandeur, triés', async () => {
    const ledger = await make();
    await ledger.record(row('b@x.com', '2026-09-15T14:00:00.000Z', 'U1'));
    await ledger.record(row('a@x.com', '2026-09-15T10:00:00.000Z', 'U1'));
    await ledger.record(row('sans@x.com', '2026-09-15T11:00:00.000Z'));
    await ledger.record(row('hors@x.com', '2026-09-20T11:00:00.000Z', 'U1'));
    await ledger.record(row('avant@x.com', '2026-09-01T11:00:00.000Z', 'U1'));

    const found = await ledger.listStartedBetween(
      new Date('2026-09-10T00:00:00.000Z'),
      new Date('2026-09-16T00:00:00.000Z'),
    );
    expect(found.map((r) => r.to)).toEqual(['a@x.com', 'b@x.com']);
    expect(found[0]?.requesterUserId).toBe('U1');
  });
});
