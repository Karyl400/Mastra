import { describe, expect, it } from 'vitest';

import { makeCancelMission } from '../../../src/features/mission/application/tools/cancel-mission';
import { makeMissionStatus } from '../../../src/features/mission/application/tools/mission-status';
import { makeStartMission } from '../../../src/features/mission/application/tools/start-mission';
import { createInMemoryMissions } from '../../../src/features/mission/infrastructure/repositories/in-memory-mission.board';
import { SlackMissionNotifier } from '../../../src/features/mission/infrastructure/providers/slack-mission.notifier';
import type { Mission } from '../../../src/features/mission/domain/entities/mission';
import { routeAssistantIntent } from '../../../src/features/notification/domain/services/routing/assistant-route';

const requestOf = (user: string, level: string, channel = 'D1') => ({
  get: (key: string) =>
    ({ slackUserId: user, slackChannel: channel, slackAccessLevel: level, slackEventTs: '9.9' })[
      key
    ],
});

type Exec = (input: unknown, ctx: { request: unknown }) => Promise<Record<string, unknown>>;
const run = (tool: unknown, input: unknown, request: unknown) =>
  (tool as { execute: Exec }).execute(input, { request });

function kit() {
  const m = createInMemoryMissions();
  const start = makeStartMission({ store: m.store, queue: m.queue, wake: () => undefined });
  return { ...m, start };
}

describe('startMission', () => {
  it('crée une mission pour un recruteur', async () => {
    const k = kit();
    const out = await run(k.start, { goal: 'Veille sur les offres' }, requestOf('U1', 'recruiter'));
    expect(out.started).toBe(true);
    expect(await k.store.list({ requesterUserId: 'U1' }, 5)).toHaveLength(1);
  });

  it('refuse un niveau sans droit, sans rien écrire', async () => {
    const k = kit();
    const out = await run(k.start, { goal: 'Veille sur les offres' }, requestOf('U1', 'readonly'));
    expect(out).toMatchObject({ started: false, reason: 'not_allowed' });
    expect(await k.store.list({}, 5)).toHaveLength(0);
  });

  it('refuse une seconde mission tant qu’une est active', async () => {
    const k = kit();
    await run(k.start, { goal: 'Première veille' }, requestOf('U1', 'full'));
    const out = await run(k.start, { goal: 'Seconde veille' }, requestOf('U1', 'full'));
    expect(out.started).toBe(false);
  });
});

describe('missionStatus et cancelMission', () => {
  it('« all » est réservé au manager', async () => {
    const k = kit();
    await run(k.start, { goal: 'Veille de Marie' }, requestOf('U2', 'recruiter'));
    const status = makeMissionStatus(k.store);
    const other = await run(status, { scope: 'all' }, requestOf('U1', 'recruiter'));
    const boss = await run(status, { scope: 'all' }, requestOf('U9', 'full'));
    expect(other.found).toBe(false);
    expect(boss.found).toBe(true);
  });

  it('annule la mission active du demandeur uniquement', async () => {
    const k = kit();
    await run(k.start, { goal: 'Veille de Marie' }, requestOf('U2', 'recruiter'));
    const cancel = makeCancelMission({ store: k.store, control: k.control });
    expect(await run(cancel, {}, requestOf('U1', 'recruiter'))).toMatchObject({
      cancelled: 'none',
    });
    expect(await run(cancel, {}, requestOf('U2', 'recruiter'))).toMatchObject({
      cancelled: 'cancelled',
    });
  });
});

describe('routage vers missionAgent', () => {
  const prev = process.env.MISSIONS;
  it('ne route que si MISSIONS=on', () => {
    process.env.MISSIONS = 'on';
    expect(routeAssistantIntent('lance une mission sur les offres')?.agentId).toBe('missionAgent');
    expect(routeAssistantIntent('la mission du poste')).toBeUndefined();
    delete process.env.MISSIONS;
    expect(routeAssistantIntent('lance une mission sur les offres')).toBeUndefined();
    if (prev) process.env.MISSIONS = prev;
  });
});

describe('SlackMissionNotifier', () => {
  const mission = { requesterUserId: 'U1', channel: 'C1', threadTs: '1.1' } as Mission;

  it('poste dans le fil avec le résultat borné', async () => {
    const sent: Array<Record<string, unknown>> = [];
    const notifier = new SlackMissionNotifier({ postMessage: async (m) => void sent.push(m) });
    await notifier.deliver(mission, { status: 'succeeded', result: 'x'.repeat(9000) });
    expect(sent[0]).toMatchObject({ channel: 'C1', thread_ts: '1.1' });
    expect(String(sent[0]!.text).length).toBeLessThan(3700);
    expect(String(sent[0]!.text)).toContain('<@U1>');
  });

  it('omet thread_ts en message direct', async () => {
    const sent: Array<Record<string, unknown>> = [];
    const notifier = new SlackMissionNotifier({ postMessage: async (m) => void sent.push(m) });
    await notifier.deliver({ ...mission, threadTs: null }, { status: 'cancelled' });
    expect(sent[0]).not.toHaveProperty('thread_ts');
  });
});
