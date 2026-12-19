import { describe, it, expect, vi } from 'vitest';
import { RequestContext } from '@mastra/core/request-context';

import { makeRescheduleCandidateInterview } from '../../../src/features/recruitment/application/tools/reschedule-candidate-interview';
import { settlePendingEmail } from '../../../src/features/recruitment/application/services/settle-pending-email';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import {
  SLACK_CHANNEL_KEY,
  SLACK_USER_ID_KEY,
  SLACK_ACCESS_LEVEL_KEY,
} from '../../../src/shared/slack-request-context';

const NOW = new Date('2026-08-14T10:00:00.000Z');
const OLD = new Date('2026-08-20T13:00:00.000Z');
const INPUT = { candidateEmail: 'Jean@Exemple.com', startsAt: '2026-08-25T15:00' };

function ctx(over: Record<string, unknown> = {}) {
  const rc = new RequestContext();
  rc.set(SLACK_CHANNEL_KEY, 'D0KARYL');
  rc.set(SLACK_USER_ID_KEY, 'U0KARYL');
  rc.set(SLACK_ACCESS_LEVEL_KEY, 'full');
  for (const [k, v] of Object.entries(over)) rc.set(k, v);
  return { requestContext: rc } as never;
}

async function setup(withTrace = true) {
  const sendText = vi.fn().mockResolvedValue({ ts: '1' });
  const pending = new InMemoryPendingInterviewEmailRepository();
  const sent = new InMemorySentInterviewRepository();
  if (withTrace) {
    await sent.record({
      to: 'jean@exemple.com',
      candidateName: 'Jean DUPONT',
      startsAt: OLD,
      position: 'Backend Developer',
      location: 'Salle A',
      sentAt: NOW,
      reminderWanted: true,
    });
  }
  const tool = toMastraTool(
    makeRescheduleCandidateInterview({
      chat: { sendText },
      sent,
      pending,
      directoryRepo: { findBySlackUserId: vi.fn().mockResolvedValue({ email: 'karyl@kisso.com' }) },
      now: () => NOW,
    }),
  );
  return { tool, sendText, pending, sent };
}

type Out = { status: string; reason?: string; hint: string };

describe('rescheduleCandidateInterview — il PRÉPARE, il n’envoie jamais', () => {
  it('pose la question et enregistre un déplacement en attente vers la nouvelle date', async () => {
    const { tool, sendText, pending } = await setup();
    const out = (await tool.execute!(INPUT as never, ctx())) as Out;

    expect(out.status).toBe('awaiting_confirmation');
    expect(out.hint).toMatch(/ne dis jamais qu'il est envoyé/i);
    expect(sendText.mock.calls[0]![1]).toContain('déplacement');
    const row = (await pending.find('D0KARYL'))!;
    expect(row).toMatchObject({ kind: 'reschedule', to: 'jean@exemple.com', reminder: true });
    expect(row.startsAt).toBe('2026-08-25T14:00:00.000Z');
  });

  it('ne rend jamais au modèle le nom, le poste ni l’ancienne date', async () => {
    const { tool } = await setup();
    const out = JSON.stringify(await tool.execute!(INPUT as never, ctx()));
    expect(out).not.toContain('Jean DUPONT');
    expect(out).not.toContain('Backend Developer');
    expect(out).not.toContain('jeudi 20');
  });

  it('refuse sans entretien enregistré, sans date lisible et sans changement de date', async () => {
    const none = await setup(false);
    expect(await none.tool.execute!(INPUT as never, ctx())).toMatchObject({ reason: 'not_found' });

    const { tool, sendText } = await setup();
    const past = { ...INPUT, startsAt: '2026-08-01T10:00' };
    expect(await tool.execute!(past as never, ctx())).toMatchObject({ reason: 'date_in_past' });
    const same = { ...INPUT, startsAt: '2026-08-20T14:00' };
    expect(await tool.execute!(same as never, ctx())).toMatchObject({ reason: 'same_date' });
    expect(sendText).not.toHaveBeenCalled();
  });

  it('refuse un demandeur non autorisé', async () => {
    const { tool, sendText } = await setup();
    const out = await tool.execute!(INPUT as never, ctx({ [SLACK_ACCESS_LEVEL_KEY]: 'readonly' }));
    expect(out).toMatchObject({ status: 'refused', reason: 'forbidden' });
    expect(sendText).not.toHaveBeenCalled();
  });
});

describe('« oui » sur un déplacement', () => {
  async function prepared() {
    const s = await setup();
    await s.tool.execute!(INPUT as never, ctx());
    const pending = (await s.pending.find('D0KARYL'))!;
    const sendEmail = vi.fn().mockResolvedValue(undefined);
    const deps = { pending: s.pending, sendEmail, sent: s.sent, now: () => NOW };
    return { ...s, pendingRow: pending, sendEmail, deps };
  }

  it('envoie le déplacement, efface l’ancienne trace et enregistre la nouvelle', async () => {
    const { pendingRow, sendEmail, deps, sent } = await prepared();
    const out = await settlePendingEmail(deps, pendingRow, 'U0KARYL');

    expect(out.kind).toBe('sent');
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(sendEmail.mock.calls[0]![1]).toContain('déplacé');
    expect(await sent.findUpcomingByEmail('jean@exemple.com', NOW)).toMatchObject({
      startsAt: new Date('2026-08-25T14:00:00.000Z'),
      candidateName: 'Jean DUPONT',
      reminderWanted: true,
    });
    expect(
      await sent.findUpcomingByEmail('jean@exemple.com', new Date('2026-08-21T00:00:00Z')),
    ).toMatchObject({ startsAt: new Date('2026-08-25T14:00:00.000Z') });
  });

  it('un second « oui » n’envoie rien de plus', async () => {
    const { pendingRow, sendEmail, deps } = await prepared();
    await settlePendingEmail(deps, pendingRow, 'U0KARYL');
    const again = await settlePendingEmail(deps, pendingRow, 'U0KARYL');
    expect(again.kind).toBe('already_settled');
    expect(sendEmail).toHaveBeenCalledOnce();
  });

  it('refuse un autre répondant, et sur échec d’envoi garde l’ancienne date', async () => {
    const { pendingRow, sendEmail, deps, sent, pending } = await prepared();
    expect((await settlePendingEmail(deps, pendingRow, 'U0AUTRE')).kind).toBe('not_yours');

    sendEmail.mockRejectedValueOnce(new Error('smtp'));
    expect((await settlePendingEmail(deps, pendingRow, 'U0KARYL')).kind).toBe('failed');
    expect(await pending.find('D0KARYL')).not.toBeNull();
    expect(await sent.findUpcomingByEmail('jean@exemple.com', NOW)).toMatchObject({
      startsAt: OLD,
    });
  });
});
