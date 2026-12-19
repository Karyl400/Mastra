import { describe, it, expect, vi } from 'vitest';
import { remindCandidates } from '../../../src/features/recruitment/application/services/reminder/remind-candidates';
import { InMemoryInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-ledger';

const NOW = new Date('2026-09-14T06:00:00.000Z');

async function setup(rows: Array<{ to: string; startsAt: string; wanted?: boolean }>) {
  const ledger = new InMemoryInterviewLedger();
  for (const r of rows) {
    await ledger.record({
      to: r.to,
      startsAt: new Date(r.startsAt),
      sentAt: new Date('2026-09-10T08:00:00.000Z'),
      candidateName: 'Jean DUPONT',
      position: 'Backend Developer',
      requesterUserId: 'U1',
      reminderWanted: r.wanted ?? true,
    });
  }
  const sendEmail = vi.fn(async () => undefined);
  const resolveContact = vi.fn(async () => 'nazer@kissohq.com');
  return {
    ledger,
    sendEmail,
    deps: { interviews: ledger, sendEmail, resolveContact, now: () => NOW },
  };
}

describe('remindCandidates', () => {
  it('rappelle le candidat de demain, une seule fois', async () => {
    const { deps, sendEmail } = await setup([
      { to: 'jean@x.com', startsAt: '2026-09-15T09:00:00.000Z' },
    ]);
    expect(await remindCandidates(deps)).toEqual({ reminded: 1, failed: 0, skipped: 0 });
    expect(sendEmail).toHaveBeenCalledWith(
      'jean@x.com',
      expect.stringMatching(/^Rappel/),
      expect.anything(),
    );
    expect(await remindCandidates(deps)).toEqual({ reminded: 0, failed: 0, skipped: 0 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('n’envoie rien sans demande de rappel ni pour un entretien lointain', async () => {
    const { deps, sendEmail } = await setup([
      { to: 'a@x.com', startsAt: '2026-09-15T09:00:00.000Z', wanted: false },
      { to: 'b@x.com', startsAt: '2026-09-20T09:00:00.000Z' },
    ]);
    expect(await remindCandidates(deps)).toEqual({ reminded: 0, failed: 0, skipped: 0 });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('n’envoie rien pour un entretien annulé entre-temps', async () => {
    const { deps, ledger, sendEmail } = await setup([
      { to: 'jean@x.com', startsAt: '2026-09-15T09:00:00.000Z' },
    ]);
    await ledger.forget('jean@x.com', new Date('2026-09-15T09:00:00.000Z'));
    expect(await remindCandidates(deps)).toEqual({ reminded: 0, failed: 0, skipped: 0 });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('rend la prise sur un échec d’envoi, pour réessayer au prochain passage', async () => {
    const { deps, sendEmail } = await setup([
      { to: 'jean@x.com', startsAt: '2026-09-15T09:00:00.000Z' },
    ]);
    sendEmail.mockRejectedValueOnce(new Error('smtp'));
    expect(await remindCandidates(deps)).toEqual({ reminded: 0, failed: 1, skipped: 0 });
    expect(await remindCandidates(deps)).toEqual({ reminded: 1, failed: 0, skipped: 0 });
  });

  it('envoie quand même, sans adresse de contact, si l’annuaire échoue', async () => {
    const { deps, sendEmail } = await setup([
      { to: 'jean@x.com', startsAt: '2026-09-15T09:00:00.000Z' },
    ]);
    deps.resolveContact.mockRejectedValueOnce(new Error('db'));
    expect((await remindCandidates(deps)).reminded).toBe(1);
    const body = (sendEmail.mock.calls[0] as unknown[])[2] as { text?: string };
    expect(JSON.stringify(body)).not.toContain('En cas d');
  });
});
