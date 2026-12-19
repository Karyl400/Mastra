import { describe, it, expect, vi } from 'vitest';
import { askInterviewFeedback } from '../../../src/features/recruitment/application/services/feedback/ask-interview-feedback';
import { InMemoryInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-ledger';
import { InMemoryInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback.repository';

const NOW = new Date('2026-09-16T05:00:00.000Z');

async function setup(rows: Array<{ to: string; startsAt: string; requester?: string }>) {
  const ledger = new InMemoryInterviewLedger();
  for (const row of rows) {
    await ledger.record({
      to: row.to,
      startsAt: new Date(row.startsAt),
      sentAt: new Date('2026-09-01T08:00:00.000Z'),
      candidateName: 'Jean DUPONT',
      position: 'Backend Developer',
      requesterUserId: row.requester,
    });
  }
  const feedback = new InMemoryInterviewFeedbackRepository();
  const sendDirectMessage = vi.fn(async () => undefined);
  const deps = { interviews: ledger, feedback, sendDirectMessage, now: () => NOW };
  return { deps, feedback, sendDirectMessage };
}

describe('askInterviewFeedback', () => {
  it('relance le demandeur le lendemain, une seule fois', async () => {
    const { deps, sendDirectMessage } = await setup([
      { to: 'jean@x.com', startsAt: '2026-09-15T13:00:00.000Z', requester: 'U1' },
    ]);
    expect(await askInterviewFeedback(deps)).toEqual({ asked: 1, failed: 0, skipped: 0 });
    expect(sendDirectMessage).toHaveBeenCalledWith('U1', expect.stringContaining('*Jean DUPONT*'));
    expect(await askInterviewFeedback(deps)).toEqual({ asked: 0, failed: 0, skipped: 1 });
    expect(sendDirectMessage).toHaveBeenCalledTimes(1);
  });

  it('ne relance pas un entretien d’aujourd’hui, à venir, trop ancien, ou sans demandeur', async () => {
    const { deps, sendDirectMessage } = await setup([
      { to: 'a@x.com', startsAt: '2026-09-16T03:00:00.000Z', requester: 'U1' },
      { to: 'b@x.com', startsAt: '2026-09-20T13:00:00.000Z', requester: 'U1' },
      { to: 'c@x.com', startsAt: '2026-09-01T13:00:00.000Z', requester: 'U1' },
      { to: 'd@x.com', startsAt: '2026-09-15T13:00:00.000Z' },
    ]);
    expect(await askInterviewFeedback(deps)).toEqual({ asked: 0, failed: 0, skipped: 0 });
    expect(sendDirectMessage).not.toHaveBeenCalled();
  });

  it('rend la prise sur un échec d’envoi, pour réessayer au prochain passage', async () => {
    const { deps, feedback } = await setup([
      { to: 'jean@x.com', startsAt: '2026-09-15T13:00:00.000Z', requester: 'U1' },
    ]);
    const failing = {
      ...deps,
      sendDirectMessage: vi.fn(async () => {
        throw new Error('slack');
      }),
    };
    expect(await askInterviewFeedback(failing)).toEqual({ asked: 0, failed: 1, skipped: 0 });
    expect(feedback.rows.size).toBe(0);
    expect(await askInterviewFeedback(deps)).toEqual({ asked: 1, failed: 0, skipped: 0 });
  });
});
