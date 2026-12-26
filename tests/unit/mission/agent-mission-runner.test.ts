import { describe, expect, it } from 'vitest';

import type { Mission } from '../../../src/features/mission/domain/entities/mission';
import { AgentMissionRunner } from '../../../src/features/mission/infrastructure/services/agent-mission-runner';
import { readSlackContext } from '../../../src/shared/slack-request-context';

const mission: Mission = {
  id: 'm1',
  requesterUserId: 'U1',
  channel: 'D1',
  threadTs: null,
  goal: 'Veille sur les outils de recrutement',
  accessLevel: 'recruiter',
  status: 'running',
  result: null,
  error: null,
  cancelRequested: false,
  createdAt: new Date(0),
  startedAt: new Date(0),
  finishedAt: null,
};

interface Seen {
  agent?: unknown;
  messages?: ReadonlyArray<{ role: string; content: string }>;
  request?: unknown;
}

function kit(reply: () => Promise<{ text: string }>) {
  const seen: Seen = {};
  const runner = {
    capabilities: {},
    resume: async () => {
      throw new Error('unused');
    },
    run: async (agent: unknown, messages: Seen['messages'], options: { request?: unknown }) => {
      seen.agent = agent;
      seen.messages = messages;
      seen.request = options.request;
      return reply();
    },
  };
  const agent = { id: 'researchAgent' };
  const sut = new AgentMissionRunner({ runner: runner as never, agent: agent as never });
  return { sut, seen, agent };
}

describe('AgentMissionRunner', () => {
  it('lance l’agent de recherche avec l’identité et le canal de la mission', async () => {
    const k = kit(async () => ({ text: 'Synthèse utile' }));
    const out = await k.sut.run(mission, new AbortController().signal);
    expect(out).toBe('Synthèse utile');
    expect(k.seen.agent).toBe(k.agent);
    expect(readSlackContext(k.seen.request)).toMatchObject({
      channel: 'D1',
      slackUserId: 'U1',
      accessLevel: 'recruiter',
    });
  });

  it('encadre l’objectif comme une entrée non fiable', async () => {
    const k = kit(async () => ({ text: 'ok' }));
    await k.sut.run(mission, new AbortController().signal);
    expect(k.seen.messages).toHaveLength(1);
    expect(k.seen.messages?.[0]?.content).toContain(mission.goal);
    expect(k.seen.messages?.[0]?.content).toMatch(/<kisso_[a-z0-9]+_user_input>/);
  });

  it('refuse un résultat vide', async () => {
    const k = kit(async () => ({ text: '   ' }));
    await expect(k.sut.run(mission, new AbortController().signal)).rejects.toThrow(
      'empty mission result',
    );
  });

  it('retire les marqueurs internes du résultat', async () => {
    const k = kit(async () => ({ text: 'Voir [SECURITY_BLOCK] et https://kisso.internal/x fin' }));
    const out = await k.sut.run(mission, new AbortController().signal);
    expect(out).not.toContain('[SECURITY_BLOCK]');
    expect(out).not.toContain('kisso.internal');
  });

  it('s’interrompt dès que le signal est levé, sans attendre l’agent', async () => {
    const k = kit(() => new Promise(() => undefined));
    const controller = new AbortController();
    const pending = k.sut.run(mission, controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('mission aborted');
  });

  it('refuse de démarrer si le signal est déjà levé', async () => {
    const k = kit(async () => ({ text: 'trop tard' }));
    const controller = new AbortController();
    controller.abort();
    await expect(k.sut.run(mission, controller.signal)).rejects.toThrow('mission aborted');
  });
});
