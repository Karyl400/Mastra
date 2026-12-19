import { describe, expect, it } from 'vitest';
import { listUpcomingInterviews } from '../../../src/features/recruitment/application/services/upcoming/list-upcoming-interviews';
import { parseUpcomingRequest } from '../../../src/features/recruitment/domain/services/upcoming/upcoming-request';
import { InMemoryInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-ledger';

const NOW = new Date('2026-08-17T08:00:00.000Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

async function ledger() {
  const repo = new InMemoryInterviewLedger();
  const base = { sentAt: NOW, position: 'Backend' };
  await repo.record({
    ...base,
    to: 'a@x.com',
    candidateName: 'Jean',
    startsAt: day(2),
    requesterUserId: 'U1',
  });
  await repo.record({
    ...base,
    to: 'b@x.com',
    candidateName: 'Awa',
    startsAt: day(20),
    requesterUserId: 'U1',
  });
  await repo.record({
    ...base,
    to: 'c@x.com',
    candidateName: 'Zoé',
    startsAt: day(3),
    requesterUserId: 'U2',
  });
  await repo.record({
    ...base,
    to: 'd@x.com',
    candidateName: 'Passé',
    startsAt: day(-2),
    requesterUserId: 'U1',
  });
  return repo;
}

describe('lecture de la demande', () => {
  it('reconnaît les formulations', () => {
    expect(parseUpcomingRequest('mes entretiens')).toEqual({ days: 60 });
    expect(parseUpcomingRequest('Donne-moi mes entretiens à venir ?')).toEqual({ days: 60 });
    expect(parseUpcomingRequest('mes entretiens cette semaine')).toEqual({ days: 7 });
    expect(parseUpcomingRequest('quels sont mes prochains entretiens')).toEqual({ days: 60 });
  });

  it('laisse passer les autres phrases', () => {
    expect(parseUpcomingRequest('Envoie un email d’entretien à jean@x.com')).toBeNull();
    expect(parseUpcomingRequest('mes entretiens avec Jean sont annulés')).toBeNull();
  });
});

describe('listUpcomingInterviews', () => {
  it('ne montre que les entretiens à venir de la personne', async () => {
    const reply = await listUpcomingInterviews(
      { lister: await ledger(), now: () => NOW },
      { userId: 'U1', days: 60 },
    );
    expect(reply).toContain('Jean');
    expect(reply).toContain('Awa');
    expect(reply).not.toContain('Zoé');
    expect(reply).not.toContain('Passé');
  });

  it('respecte la fenêtre de la semaine', async () => {
    const reply = await listUpcomingInterviews(
      { lister: await ledger(), now: () => NOW },
      { userId: 'U1', days: 7 },
    );
    expect(reply).toContain('Jean');
    expect(reply).not.toContain('Awa');
  });

  it('dit honnêtement qu’il n’y a rien', async () => {
    const reply = await listUpcomingInterviews(
      { lister: await ledger(), now: () => NOW },
      { userId: 'U9', days: 60 },
    );
    expect(reply).toContain('aucun entretien');
  });
});
