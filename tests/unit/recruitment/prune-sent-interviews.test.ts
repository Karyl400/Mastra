import { describe, it, expect } from 'vitest';
import { pruneSentInterviews } from '../../../src/features/recruitment/application/services/prune-sent-interviews';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-10-01T08:00:00.000Z');

function sent(to: string, startsAt: Date) {
  return { to, startsAt, sentAt: NOW };
}

describe('pruneSentInterviews', () => {
  it('garde l’entretien jusqu’à 30 jours après sa date, puis l’efface', async () => {
    const repo = new InMemorySentInterviewRepository();
    await repo.record(sent('vieux@exemple.com', new Date(NOW.getTime() - 31 * DAY)));
    await repo.record(sent('recent@exemple.com', new Date(NOW.getTime() - 29 * DAY)));

    expect(await pruneSentInterviews(repo, NOW)).toBe(1);
    expect(await repo.forget('vieux@exemple.com', new Date(NOW.getTime() - 31 * DAY))).toBe(0);
    expect(await repo.forget('recent@exemple.com', new Date(NOW.getTime() - 29 * DAY))).toBe(1);
  });

  it('rend null sans lever quand la base est illisible', async () => {
    const broken = {
      record: async () => undefined,
      findUpcomingByEmail: async () => null,
      forget: async () => 0,
      pruneEndedBefore: async () => {
        throw new Error('base indisponible');
      },
    };
    expect(await pruneSentInterviews(broken, NOW)).toBeNull();
  });
});
