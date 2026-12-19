import { describe, it, expect, vi } from 'vitest';
import { settlePendingEmail } from '../../../src/features/recruitment/application/services/settle-pending-email';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';
import type { PendingInterviewEmail } from '../../../src/features/recruitment/domain/ports/pending-email.repository';

const NOW = new Date('2026-08-01T08:00:00.000Z');
const STARTS = '2026-09-15T13:00:00.000Z';

function pending(over: Partial<PendingInterviewEmail> = {}): PendingInterviewEmail {
  return {
    conversationId: 'D0KARYL',
    requesterUserId: 'U0KARYL',
    to: 'jean@exemple.com',
    candidateName: 'Jean DUPONT',
    startsAt: STARTS,
    position: 'Backend Developer',
    location: null,
    replyTo: 'karyl@kisso.com',
    createdAt: NOW,
    ...over,
  };
}

async function setup(row: PendingInterviewEmail, sendEmail = vi.fn(async () => undefined)) {
  const repo = new InMemoryPendingInterviewEmailRepository();
  const sent = new InMemorySentInterviewRepository();
  await repo.save(row);
  return { repo, sent, sendEmail, deps: { pending: repo, sent, sendEmail, now: () => NOW } };
}

describe('settlePendingEmail — invitation', () => {
  it('garde la trace de l’entretien envoyé', async () => {
    const { deps, sent } = await setup(pending());
    const outcome = await settlePendingEmail(deps, pending(), 'U0KARYL');

    expect(outcome.kind).toBe('sent');
    const trace = await sent.findUpcomingByEmail('jean@exemple.com', NOW);
    expect(trace?.startsAt.toISOString()).toBe(STARTS);
    expect(trace?.position).toBe('Backend Developer');
    expect(trace?.requesterUserId).toBe('U0KARYL');
  });

  it('retient que le rappel est voulu, seulement si le demandeur l’a laissé actif', async () => {
    const wanted = await setup(pending({ reminder: true }));
    await settlePendingEmail(wanted.deps, pending({ reminder: true }), 'U0KARYL');
    expect((await wanted.sent.findUpcomingByEmail('jean@exemple.com', NOW))?.reminderWanted).toBe(
      true,
    );

    const refused = await setup(pending({ reminder: false }));
    await settlePendingEmail(refused.deps, pending({ reminder: false }), 'U0KARYL');
    expect((await refused.sent.findUpcomingByEmail('jean@exemple.com', NOW))?.reminderWanted).toBe(
      false,
    );
  });

  it('ne garde aucune trace quand l’envoi échoue', async () => {
    const failing = vi.fn(async () => {
      throw new Error('smtp');
    });
    const { deps, sent } = await setup(pending(), failing);
    const outcome = await settlePendingEmail(deps, pending(), 'U0KARYL');

    expect(outcome.kind).toBe('failed');
    expect(await sent.findUpcomingByEmail('jean@exemple.com', NOW)).toBeNull();
  });

  it('reste « envoyé » si la trace ne peut pas être écrite', async () => {
    const { repo, sendEmail } = await setup(pending());
    const broken = {
      record: async () => {
        throw new Error('base');
      },
      forget: async () => 0,
      findUpcomingByEmail: async () => null,
    };
    const outcome = await settlePendingEmail(
      { pending: repo, sendEmail, sent: broken, now: () => NOW },
      pending(),
      'U0KARYL',
    );
    expect(outcome.kind).toBe('sent');
  });
});

describe('settlePendingEmail — annulation', () => {
  const cancel = () => pending({ kind: 'cancel' });

  it('envoie le gabarit d’annulation, efface la trace et rend la prise', async () => {
    const { deps, sent, sendEmail, repo } = await setup(cancel());
    await sent.record({ to: 'jean@exemple.com', startsAt: new Date(STARTS), sentAt: NOW });

    const outcome = await settlePendingEmail(deps, cancel(), 'U0KARYL');

    expect(outcome.kind).toBe('sent');
    expect(outcome.reply).toContain('annulation');
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [to, subject] = sendEmail.mock.calls[0] as unknown as [string, string];
    expect(to).toBe('jean@exemple.com');
    expect(subject).toContain('Annulation');
    expect(await sent.findUpcomingByEmail('jean@exemple.com', NOW)).toBeNull();
    expect(await repo.find('D0KARYL')).toBeNull();
  });

  it('refuse un autre répondant sans rien envoyer ni effacer', async () => {
    const { deps, sendEmail, repo } = await setup(cancel());
    const outcome = await settlePendingEmail(deps, cancel(), 'U0AUTRE');

    expect(outcome.kind).toBe('not_yours');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await repo.find('D0KARYL')).not.toBeNull();
  });

  it('un second « oui » n’envoie rien de plus', async () => {
    const { deps, sendEmail } = await setup(cancel());
    await settlePendingEmail(deps, cancel(), 'U0KARYL');
    const second = await settlePendingEmail(deps, cancel(), 'U0KARYL');

    expect(second.kind).toBe('already_settled');
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('rend la prise sur échec d’envoi et garde la trace', async () => {
    const failing = vi.fn(async () => {
      throw new Error('smtp');
    });
    const { deps, sent, repo } = await setup(cancel(), failing);
    await sent.record({ to: 'jean@exemple.com', startsAt: new Date(STARTS), sentAt: NOW });

    const outcome = await settlePendingEmail(deps, cancel(), 'U0KARYL');

    expect(outcome.kind).toBe('failed');
    expect(await repo.find('D0KARYL')).not.toBeNull();
    expect(await sent.findUpcomingByEmail('jean@exemple.com', NOW)).not.toBeNull();
  });

  it('n’envoie rien si l’entretien est déjà passé', async () => {
    const { deps, sendEmail } = await setup(cancel());
    const later = { ...deps, now: () => new Date('2026-10-01T08:00:00.000Z') };
    const outcome = await settlePendingEmail(later, cancel(), 'U0KARYL');

    expect(outcome.kind).toBe('expired');
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
