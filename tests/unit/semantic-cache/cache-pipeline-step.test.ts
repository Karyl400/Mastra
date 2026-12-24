import { describe, expect, it, vi } from 'vitest';

import { learnFromTurn } from '../../../src/features/notification/infrastructure/handlers/cache/semantic-cache-learn';
import { probeCache } from '../../../src/features/notification/infrastructure/handlers/cache/semantic-cache-step';
import { shortcutAnswer } from '../../../src/features/notification/infrastructure/handlers/turn/answer-without-model';
import { makeSemanticCache } from '../../../src/features/semantic-cache/application/services/semantic-cache';
import { InMemorySemanticCacheRepository } from '../../../src/features/semantic-cache/infrastructure/repositories/in-memory-semantic-cache.repository';

const embedder = { embed: async (texts: readonly string[]) => texts.map(() => [1, 0]) };
const cacheIn = (mode: 'shadow' | 'on') =>
  makeSemanticCache({
    mode,
    generation: 'g',
    repository: new InMemorySemanticCacheRepository(),
    embedder,
  });

function world(mode: 'shadow' | 'on' | null, over: Record<string, unknown> = {}) {
  const audit = vi.fn(async () => undefined);
  const self = { semanticCache: mode ? cacheIn(mode) : null, audit } as never;
  const ctx = {
    text: 'Comment je demande un congé ?',
    history: [],
    accessLevel: 'readonly',
    requesterIdentity: Promise.resolve({ displayName: 'Awa', email: null, employeeId: null }),
    ...over,
  } as never;
  return { self, ctx, audit, state: { agentId: 'onboardingOrchestrator' } as never };
}
const turn = { agentId: 'onboardingOrchestrator', answer: 'Auprès de ton manager.', toolCalls: [] };

describe('étapes du cache dans le pipeline', () => {
  it('sans cache injecté : rien ne se passe', async () => {
    const w = world(null);
    expect(await probeCache(w.self, w.ctx, w.state, 'onboardingOrchestrator')).toBeUndefined();
    await learnFromTurn(w.self, w.ctx, w.state, turn);
    expect(w.audit).not.toHaveBeenCalled();
  });

  it('mode on : écrit puis sert la même question', async () => {
    const w = world('on');
    await learnFromTurn(w.self, w.ctx, w.state, turn);
    expect(await probeCache(w.self, w.ctx, w.state, 'onboardingOrchestrator')).toBe(turn.answer);
  });

  it('mode shadow : ne sert rien, garde la réponse pour la comparaison et la journalise', async () => {
    const w = world('shadow');
    await learnFromTurn(w.self, w.ctx, w.state, turn);
    expect(await probeCache(w.self, w.ctx, w.state, 'onboardingOrchestrator')).toBeUndefined();
    expect((w.state as { cacheShadow?: unknown }).cacheShadow).toMatchObject({
      answer: turn.answer,
    });
    await learnFromTurn(w.self, w.ctx, w.state, { ...turn, answer: 'Autre réponse.' });
    const phases = (w.audit.mock.calls as unknown as Array<[{ details: { phase: string } }]>).map(
      (c) => c[0].details.phase,
    );
    expect(phases).toContain('compare');
  });

  it('un fil déjà engagé, une note d’accueil ou un agent imposé ne passent jamais par le cache', async () => {
    for (const over of [
      { history: [{}] },
      { onboardingReminder: 'x' },
      { forcedAgentId: 'a' },
      { accessLevel: undefined },
    ]) {
      const w = world('on', over);
      await learnFromTurn(w.self, w.ctx, w.state, turn);
      expect(await probeCache(w.self, w.ctx, w.state, 'onboardingOrchestrator')).toBeUndefined();
    }
  });

  it('le journal ne reçoit jamais le texte de la question ni de la réponse', async () => {
    const w = world('on');
    await learnFromTurn(w.self, w.ctx, w.state, turn);
    await probeCache(w.self, w.ctx, w.state, 'onboardingOrchestrator');
    const logged = JSON.stringify(w.audit.mock.calls);
    expect(logged).not.toContain('congé');
    expect(logged).not.toContain('manager');
  });

  it('le refus manager prime sur le cache, et un agent ouvert passe au cache', async () => {
    const w = world('on');
    const refused = await shortcutAnswer(w.self, w.ctx, w.state, 'recruitmentAgent');
    expect(refused?.reason).toBe('manager_only');
    await learnFromTurn(w.self, w.ctx, w.state, turn);
    const served = await shortcutAnswer(w.self, w.ctx, w.state, 'onboardingOrchestrator');
    expect(served).toEqual({ text: turn.answer, reason: 'semantic_cache' });
  });
});
