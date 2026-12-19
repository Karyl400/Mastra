import { RequestContext } from '@mastra/core/request-context';
import { describe, expect, it, vi } from 'vitest';

import { makeOfferInterviewSlots } from '../../../../src/features/recruitment/application/tools/offer-interview-slots';
import { toMastraTool } from '../../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import {
  SLACK_ACCESS_LEVEL_KEY,
  SLACK_CHANNEL_KEY,
  SLACK_EVENT_TS_KEY,
  SLACK_USER_ID_KEY,
} from '../../../../src/shared/slack-request-context';

const NOW = new Date('2030-01-01T08:00:00Z');

function ctx(level = 'recruiter', eventTs = '100.1') {
  const rc = new RequestContext();
  rc.set(SLACK_CHANNEL_KEY, 'D0X');
  rc.set(SLACK_USER_ID_KEY, 'U0X');
  rc.set(SLACK_ACCESS_LEVEL_KEY, level);
  rc.set(SLACK_EVENT_TS_KEY, eventTs);
  return { requestContext: rc } as never;
}

function setup(sendOk = true) {
  const sendText = sendOk
    ? vi.fn().mockResolvedValue({ ts: '1' })
    : vi.fn().mockRejectedValue(new Error('slack'));
  const create = vi.fn().mockResolvedValue(undefined);
  const tool = toMastraTool(
    makeOfferInterviewSlots({ chat: { sendText }, offers: { create } as never, now: () => NOW }),
  );
  return { tool, sendText, create };
}

const INPUT = { slots: ['2030-01-02T10:00', '2030-01-03T10:00'], links: 2 };

describe('offerInterviewSlots', () => {
  it('poste les liens au demandeur et ne rend aucun lien au modèle', async () => {
    const { tool, sendText, create } = setup();
    const out = await tool.execute!(INPUT as never, ctx());
    expect(create).toHaveBeenCalledOnce();
    expect(sendText).toHaveBeenCalledOnce();
    expect(sendText.mock.calls[0][1]).toContain('/reserver/');
    expect(JSON.stringify(out)).not.toContain('/reserver/');
  });

  it('refuse un non-recruteur sans rien écrire', async () => {
    const { tool, sendText, create } = setup();
    const out = (await tool.execute!(INPUT as never, ctx('readonly'))) as { reason: string };
    expect(out.reason).toBe('forbidden');
    expect(create).not.toHaveBeenCalled();
    expect(sendText).not.toHaveBeenCalled();
  });

  it('refuse des créneaux illisibles', async () => {
    const { tool, create } = setup();
    const out = (await tool.execute!({ slots: ['bientôt'] } as never, ctx())) as {
      reason: string;
    };
    expect(out.reason).toBe('bad_slots');
    expect(create).not.toHaveBeenCalled();
  });

  it('ne crée pas deux fois les liens d’un même message', async () => {
    const { tool, create } = setup();
    await tool.execute!(INPUT as never, ctx());
    const again = (await tool.execute!(INPUT as never, ctx())) as { reason: string };
    expect(again.reason).toBe('already_prepared');
    expect(create).toHaveBeenCalledOnce();
  });

  it('dit qu’il n’a rien partagé quand Slack échoue', async () => {
    const { tool } = setup(false);
    const out = (await tool.execute!(INPUT as never, ctx())) as { reason: string };
    expect(out.reason).toBe('post_failed');
  });
});
