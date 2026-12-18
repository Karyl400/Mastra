import { describe, it, expect, vi } from 'vitest';
import { RequestContext } from '@mastra/core/request-context';

import { makeCancelCandidateInterview } from '../../../src/features/recruitment/application/tools/cancel-candidate-interview';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import {
  SLACK_CHANNEL_KEY,
  SLACK_USER_ID_KEY,
  SLACK_ACCESS_LEVEL_KEY,
} from '../../../src/shared/slack-request-context';

const NOW = new Date('2026-08-14T10:00:00.000Z');
const STARTS = new Date('2026-08-20T13:00:00.000Z');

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
      startsAt: STARTS,
      position: 'Backend Developer',
      sentAt: NOW,
    });
  }
  const tool = toMastraTool(
    makeCancelCandidateInterview({
      chat: { sendText },
      sent,
      pending,
      directoryRepo: { findBySlackUserId: vi.fn().mockResolvedValue({ email: 'karyl@kisso.com' }) },
      now: () => NOW,
    }),
  );
  return { tool, sendText, pending };
}

const INPUT = { candidateEmail: 'Jean@Exemple.com' };

describe('cancelCandidateInterview — il PRÉPARE, il n’envoie jamais', () => {
  it('pose la question, enregistre une annulation en attente et ne dit pas « envoyé »', async () => {
    const { tool, sendText, pending } = await setup();
    const out = (await tool.execute!(INPUT as never, ctx())) as { status: string; hint: string };

    expect(out.status).toBe('awaiting_confirmation');
    expect(out.hint).toMatch(/ne dis jamais qu'il est envoyé/i);
    expect(sendText).toHaveBeenCalledOnce();
    expect(sendText.mock.calls[0]![1]).toContain('Annulation');

    const row = (await pending.find('D0KARYL'))!;
    expect(row.kind).toBe('cancel');
    expect(row.to).toBe('jean@exemple.com');
    expect(row.startsAt).toBe(STARTS.toISOString());
  });

  it('ne rend jamais au modèle l’adresse ni les détails de l’entretien trouvé', async () => {
    const { tool } = await setup();
    const out = JSON.stringify(await tool.execute!(INPUT as never, ctx()));
    expect(out).not.toContain('Jean DUPONT');
    expect(out).not.toContain('Backend Developer');
  });

  it('refuse sans rien afficher quand aucun entretien n’est enregistré', async () => {
    const { tool, sendText, pending } = await setup(false);
    const out = (await tool.execute!(INPUT as never, ctx())) as { status: string; reason: string };

    expect(out).toMatchObject({ status: 'refused', reason: 'not_found' });
    expect(sendText).not.toHaveBeenCalled();
    expect(await pending.find('D0KARYL')).toBeNull();
  });

  it('refuse un demandeur qui n’est pas manager', async () => {
    const { tool, sendText, pending } = await setup();
    const out = (await tool.execute!(
      INPUT as never,
      ctx({ [SLACK_ACCESS_LEVEL_KEY]: 'readonly' }),
    )) as {
      reason: string;
    };

    expect(out.reason).toBe('forbidden');
    expect(sendText).not.toHaveBeenCalled();
    expect(await pending.find('D0KARYL')).toBeNull();
  });

  it('refuse hors Slack', async () => {
    const { tool } = await setup();
    const out = (await tool.execute!(
      INPUT as never,
      { requestContext: new RequestContext() } as never,
    )) as {
      reason: string;
    };
    expect(out.reason).toBe('no_slack_context');
  });

  it('efface la préparation quand la question n’a pas pu s’afficher', async () => {
    const { tool, sendText, pending } = await setup();
    sendText.mockRejectedValueOnce(new Error('slack'));
    const out = (await tool.execute!(INPUT as never, ctx())) as { reason: string };

    expect(out.reason).toBe('post_failed');
    expect(await pending.find('D0KARYL')).toBeNull();
  });
});
