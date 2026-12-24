import { describe, expect, it } from 'vitest';

import { makeSemanticCache } from '../../../src/features/semantic-cache/application/services/semantic-cache';
import { InMemorySemanticCacheRepository } from '../../../src/features/semantic-cache/infrastructure/repositories/in-memory-semantic-cache.repository';
import type { QuestionEmbedder } from '../../../src/features/semantic-cache/domain/ports/question-embedder';

const VOCAB = ['conge', 'demande', 'wifi', 'mot', 'passe', 'badge', 'salaire'];
const bagOfWords: QuestionEmbedder = {
  async embed(texts) {
    return texts.map((text) => {
      const words = text.split(' ');
      const vector = VOCAB.map((word) => (words.some((w) => w.startsWith(word)) ? 1 : 0));
      return vector.some(Boolean) ? vector : [0.001, ...vector.slice(1)];
    });
  },
};
const ASK = { agentId: 'onboardingOrchestrator', accessLevel: 'readonly' };
const turn = (question: string, answer: string) => ({
  question,
  answer,
  toolCalls: [] as string[],
  hasHistory: false,
  requesterNames: ['Awa'],
});
const build = (embedder: QuestionEmbedder = bagOfWords) =>
  makeSemanticCache({
    mode: 'on',
    generation: 'g1',
    repository: new InMemorySemanticCacheRepository(),
    embedder,
    now: () => new Date('2026-12-24T10:00:00Z'),
  });

describe('cache sémantique', () => {
  it('écrit une réponse admise, puis la rend sur la même question (étage exact)', async () => {
    const cache = build();
    expect(
      await cache.remember(turn('Comment je demande un congé ?', 'Auprès de ton manager.'), ASK),
    ).toEqual({ stored: true });
    const found = await cache.lookup('comment je demande un conge', ASK);
    expect(found).toMatchObject({ kind: 'hit', answer: 'Auprès de ton manager.', similarity: 1 });
  });

  it('rend une reformulation proche par le vecteur', async () => {
    const cache = build();
    await cache.remember(turn('Comment je demande un congé ?', 'Auprès de ton manager.'), ASK);
    const found = await cache.lookup('Où je demande mon congé ?', ASK);
    expect(found).toMatchObject({ kind: 'hit', answer: 'Auprès de ton manager.' });
  });

  it('ne rend pas une question lointaine', async () => {
    const cache = build();
    await cache.remember(turn('Comment je demande un congé ?', 'Auprès de ton manager.'), ASK);
    expect(await cache.lookup('Quel est le mot de passe du wifi ?', ASK)).toMatchObject({
      kind: 'miss',
      reason: 'below_threshold',
    });
  });

  it('ne mélange jamais deux niveaux d’accès, deux agents ni deux générations', async () => {
    const repository = new InMemorySemanticCacheRepository();
    const now = () => new Date('2026-12-24T10:00:00Z');
    const base = { mode: 'on' as const, repository, embedder: bagOfWords, now };
    const writer = makeSemanticCache({ ...base, generation: 'g1' });
    await writer.remember(turn('Comment je demande un congé ?', 'R'), {
      ...ASK,
      accessLevel: 'full',
    });
    expect((await writer.lookup('Comment je demande un congé ?', ASK)).kind).toBe('miss');
    expect(
      (
        await writer.lookup('Comment je demande un congé ?', {
          ...ASK,
          accessLevel: 'full',
          agentId: 'knowledgeAgent',
        })
      ).kind,
    ).toBe('miss');
    const next = makeSemanticCache({ ...base, generation: 'g2' });
    expect(
      (await next.lookup('Comment je demande un congé ?', { ...ASK, accessLevel: 'full' })).kind,
    ).toBe('miss');
  });

  it('refuse d’écrire un tour qui a appelé un outil, et un doublon', async () => {
    const cache = build();
    expect(
      await cache.remember(
        { ...turn('Quelle règle pour le badge ?', 'X'), toolCalls: ['findPersonByName'] },
        ASK,
      ),
    ).toEqual({ stored: false, reason: 'tool_used' });
    await cache.remember(turn('Quelle règle pour le badge ?', 'X'), ASK);
    expect(await cache.remember(turn('quelle regle pour le badge', 'X'), ASK)).toEqual({
      stored: false,
      reason: 'duplicate',
    });
  });

  it('une panne de l’embedder ne bloque rien : miss, et rien n’est écrit', async () => {
    const broken: QuestionEmbedder = {
      embed: async () => {
        throw new Error('modèle absent');
      },
    };
    const cache = build(broken);
    expect(await cache.remember(turn('Quelle règle pour le badge ?', 'X'), ASK)).toEqual({
      stored: false,
      reason: 'embed_failed',
    });
    expect((await cache.lookup('Quelle règle pour le badge ?', ASK)).kind).toBe('miss');
  });

  it('compte les réponses servies', async () => {
    const repository = new InMemorySemanticCacheRepository();
    const cache = makeSemanticCache({
      mode: 'on',
      generation: 'g',
      repository,
      embedder: bagOfWords,
      now: () => new Date('2026-12-24T10:00:00Z'),
    });
    await cache.remember(turn('Comment je demande un congé ?', 'R'), ASK);
    const found = await cache.lookup('Comment je demande un congé ?', ASK);
    if (found.kind === 'hit') await cache.noteServed(found.id);
    const [stored] = await repository.findByScope(
      'onboardingOrchestrator|readonly|g',
      new Date('2026-12-24T10:00:00Z'),
    );
    expect(stored?.hits).toBe(1);
  });
});
