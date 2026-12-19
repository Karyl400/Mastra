import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from '../../../src/infrastructure/database/schema';
import { DrizzleInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/drizzle-interview-feedback.repository';
import { DrizzleInterviewFeedbackArchive } from '../../../src/features/recruitment/infrastructure/repositories/feedback/drizzle-interview-feedback-archive';
import { InMemoryInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback.repository';
import { InMemoryInterviewFeedbackArchive } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback-archive';
import type {
  InterviewFeedbackArchive,
  InterviewFeedbackRepository,
} from '../../../src/features/recruitment/domain/ports/interview-feedback.repository';

let client: Client | null = null;

interface Pair {
  repo: InterviewFeedbackRepository;
  archive: InterviewFeedbackArchive;
}

async function makeDrizzle(): Promise<Pair> {
  client = createClient({ url: ':memory:' });
  await client.execute(
    'CREATE TABLE "interview_feedback" ("id" text PRIMARY KEY, "requester_user_id" text NOT NULL, "candidate_name" text, "position" text, "starts_at" integer NOT NULL, "asked_at" integer NOT NULL, "status" text NOT NULL, "opinion" text, "answered_at" integer)',
  );
  const db = () => drizzle(client!, { schema });
  return {
    repo: new DrizzleInterviewFeedbackRepository(db),
    archive: new DrizzleInterviewFeedbackArchive(db),
  };
}

async function makeMemory(): Promise<Pair> {
  const repo = new InMemoryInterviewFeedbackRepository();
  return { repo, archive: new InMemoryInterviewFeedbackArchive(repo.rows) };
}

afterEach(() => {
  client?.close();
  client = null;
});

const ASKED = new Date('2026-09-16T06:00:00.000Z');
const input = (id: string, over: Partial<{ user: string; name: string; at: Date }> = {}) => ({
  id,
  requesterUserId: over.user ?? 'U1',
  candidateName: over.name ?? 'Jean DUPONT',
  position: 'Backend Developer',
  startsAt: over.at ?? new Date('2026-09-15T13:00:00.000Z'),
  askedAt: ASKED,
});

describe.each([
  ['en mémoire', makeMemory],
  ['Drizzle (vraie base libsql)', makeDrizzle],
])('InterviewFeedbackRepository — %s', (_name, make) => {
  let pair: Pair;
  beforeEach(async () => {
    pair = await make();
  });

  it('la prise ne réussit qu’une fois par entretien', async () => {
    expect(await pair.repo.claim(input('a'))).toBe(true);
    expect(await pair.repo.claim(input('a'))).toBe(false);
  });

  it('libérer une prise permet de la reprendre', async () => {
    await pair.repo.claim(input('a'));
    await pair.repo.release('a');
    expect(await pair.repo.claim(input('a'))).toBe(true);
  });

  it('rend la plus ancienne question en attente du demandeur', async () => {
    await pair.repo.claim(input('a', { user: 'U2' }));
    await pair.repo.claim(input('b'));
    expect((await pair.repo.findAskedFor('U1'))?.id).toBe('b');
    expect(await pair.repo.findAskedFor('U3')).toBeNull();
  });

  it('une réponse ne compte qu’une fois', async () => {
    await pair.repo.claim(input('a'));
    expect(await pair.repo.answer('a', 'answered', 'Très bon', ASKED)).toBe(1);
    expect(await pair.repo.answer('a', 'answered', 'Autre', ASKED)).toBe(0);
    expect(await pair.repo.findAskedFor('U1')).toBeNull();
  });

  it('retrouve les avis rendus par nom, accents et casse ignorés, jamais ceux en attente', async () => {
    await pair.repo.claim(input('a', { name: 'Éloïse Traoré' }));
    await pair.repo.claim(input('b', { name: 'Jean Dupont' }));
    await pair.repo.answer('a', 'answered', 'Solide', ASKED);
    expect((await pair.archive.findByCandidateName('eloise')).map((r) => r.id)).toEqual(['a']);
    expect(await pair.archive.findByCandidateName('rao')).toEqual([]);
    expect(await pair.archive.findByCandidateName('dupont')).toEqual([]);
  });

  it('purge les entretiens antérieurs à la date limite', async () => {
    await pair.repo.claim(input('old', { at: new Date('2026-01-01T10:00:00.000Z') }));
    await pair.repo.claim(input('new'));
    expect(await pair.archive.pruneInterviewsBefore(new Date('2026-06-01T00:00:00.000Z'))).toBe(1);
    expect(await pair.repo.claim(input('new'))).toBe(false);
    expect(await pair.repo.claim(input('old'))).toBe(true);
  });
});
