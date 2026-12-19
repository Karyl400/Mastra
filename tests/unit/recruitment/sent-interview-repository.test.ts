import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleSentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/drizzle-sent-interview.repository';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';
import type { SentInterviewRepository } from '../../../src/features/recruitment/domain/ports/sent-interview.repository';

let client: Client | null = null;

async function makeDrizzleRepo(): Promise<SentInterviewRepository> {
  client = createClient({ url: ':memory:' });
  await client.execute(
    'CREATE TABLE "sent_interview" ("to_email" text NOT NULL, "starts_at" integer NOT NULL, "candidate_name" text, "position" text, "location" text, "sent_at" integer NOT NULL, "requester_user_id" text, "reminder_wanted" integer, "reminded_at" integer, "calendar_event_id" text, PRIMARY KEY ("to_email", "starts_at"))',
  );
  return new DrizzleSentInterviewRepository(() => drizzle(client!, { schema }));
}

afterEach(() => {
  client?.close();
  client = null;
});

const NOW = new Date('2026-08-01T08:00:00.000Z');
const FUTURE = new Date('2026-09-15T13:00:00.000Z');
const LATER = new Date('2026-10-15T13:00:00.000Z');
const PAST = new Date('2026-07-01T13:00:00.000Z');

function sent(over: Partial<{ to: string; startsAt: Date }> = {}) {
  return {
    to: over.to ?? 'jean@exemple.com',
    candidateName: 'Jean DUPONT',
    startsAt: over.startsAt ?? FUTURE,
    position: 'Backend Developer',
    location: null,
    sentAt: NOW,
  };
}

const implementations: [string, () => Promise<SentInterviewRepository>][] = [
  ['en mémoire', async () => new InMemorySentInterviewRepository()],
  ['Drizzle (vraie base libsql)', makeDrizzleRepo],
];

describe.each(implementations)('SentInterviewRepository — %s', (_name, make) => {
  let repo: SentInterviewRepository;
  beforeEach(async () => {
    repo = await make();
  });

  it('retrouve un entretien à venir sans tenir compte de la casse de l’adresse', async () => {
    await repo.record(sent());
    const found = await repo.findUpcomingByEmail('  JEAN@Exemple.com ', NOW);
    expect(found?.startsAt.getTime()).toBe(FUTURE.getTime());
    expect(found?.candidateName).toBe('Jean DUPONT');
  });

  it('ne rend pas un entretien déjà passé', async () => {
    await repo.record(sent({ startsAt: PAST }));
    expect(await repo.findUpcomingByEmail('jean@exemple.com', NOW)).toBeNull();
  });

  it('rend le plus proche quand il y en a plusieurs', async () => {
    await repo.record(sent({ startsAt: LATER }));
    await repo.record(sent({ startsAt: FUTURE }));
    const found = await repo.findUpcomingByEmail('jean@exemple.com', NOW);
    expect(found?.startsAt.getTime()).toBe(FUTURE.getTime());
  });

  it('un second enregistrement du même entretien ne le double pas', async () => {
    await repo.record(sent());
    await repo.record(sent());
    expect(await repo.forget('jean@exemple.com', FUTURE)).toBe(1);
    expect(await repo.forget('jean@exemple.com', FUTURE)).toBe(0);
  });

  it('forget rend 0 pour un entretien inconnu', async () => {
    expect(await repo.forget('personne@exemple.com', FUTURE)).toBe(0);
  });

  it('pruneEndedBefore ne retire que les entretiens terminés avant la borne', async () => {
    await repo.record(sent({ startsAt: PAST }));
    await repo.record(sent({ startsAt: FUTURE }));
    const removed = await repo.pruneEndedBefore(new Date('2026-07-15T00:00:00.000Z'));
    expect(removed).toBe(1);
    expect(await repo.findUpcomingByEmail('jean@exemple.com', NOW)).not.toBeNull();
  });
});
