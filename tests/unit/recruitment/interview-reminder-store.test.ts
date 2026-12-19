import { describe, it, expect, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/drizzle-interview-ledger';
import { InMemoryInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-ledger';
import type { InterviewReminderStore } from '../../../src/features/recruitment/domain/ports/interview-reminder.repository';
import type { SentInterviewRepository } from '../../../src/features/recruitment/domain/ports/sent-interview.repository';

type Ledger = SentInterviewRepository & InterviewReminderStore;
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

const START = new Date('2026-09-15T14:00:00.000Z');
const AT = new Date('2026-09-14T06:00:00.000Z');
const row = (to: string, reminderWanted: boolean, startsAt = START) => ({
  to,
  startsAt,
  sentAt: new Date('2026-09-01T08:00:00.000Z'),
  reminderWanted,
});

describe.each([
  ['en mémoire', async (): Promise<Ledger> => new InMemoryInterviewLedger()],
  ['Drizzle (vraie base libsql)', makeDrizzle],
])('InterviewReminderStore — %s', (_name, make) => {
  it('ne liste que les entretiens à rappeler, dans la fenêtre', async () => {
    const store = await make();
    await store.record(row('oui@x.com', true));
    await store.record(row('non@x.com', false));
    await store.record(row('loin@x.com', true, new Date('2026-09-30T14:00:00.000Z')));
    const found = await store.listUpcomingBetween(
      new Date('2026-09-14T00:00:00.000Z'),
      new Date('2026-09-17T00:00:00.000Z'),
    );
    expect(found.map((r) => r.to)).toEqual(['oui@x.com']);
    expect(found[0]?.reminderWanted).toBe(true);
  });

  it('la prise rend vrai une seule fois : c’est la protection contre le doublon', async () => {
    const store = await make();
    await store.record(row('Oui@X.com', true));
    expect(await store.claimReminder('oui@x.com', START, AT)).toBe(true);
    expect(await store.claimReminder('oui@x.com', START, AT)).toBe(false);
    expect(
      await store.listUpcomingBetween(
        new Date('2026-09-14T00:00:00Z'),
        new Date('2026-09-17T00:00:00Z'),
      ),
    ).toEqual([]);
  });

  it('refuse la prise sans demande de rappel, ou après annulation', async () => {
    const store = await make();
    await store.record(row('non@x.com', false));
    await store.record(row('annule@x.com', true));
    await store.forget('annule@x.com', START);
    expect(await store.claimReminder('non@x.com', START, AT)).toBe(false);
    expect(await store.claimReminder('annule@x.com', START, AT)).toBe(false);
  });

  it('rend la prise après un échec, et la re-invitation ne l’efface pas', async () => {
    const store = await make();
    await store.record(row('oui@x.com', true));
    await store.claimReminder('oui@x.com', START, AT);
    await store.record(row('oui@x.com', true));
    expect(await store.claimReminder('oui@x.com', START, AT)).toBe(false);
    await store.releaseReminder('oui@x.com', START);
    expect(await store.claimReminder('oui@x.com', START, AT)).toBe(true);
  });
});
