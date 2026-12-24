import { describe, expect, it } from 'vitest';

import { admissionRefusal } from '../../../src/features/semantic-cache/domain/services/cache-admission';
import { semanticCacheMode } from '../../../src/features/semantic-cache/domain/services/cache-policy';
import { decideMatch } from '../../../src/features/semantic-cache/domain/services/match-decision';
import { sameFacts } from '../../../src/features/semantic-cache/domain/services/match-verification';
import { normalizeQuestion } from '../../../src/features/semantic-cache/domain/services/question-normalizer';
import { answerOverlap } from '../../../src/features/semantic-cache/domain/services/answer-overlap';
import type { CachedAnswer } from '../../../src/features/semantic-cache/domain/ports/semantic-cache.repository';

const ok = {
  question: 'Comment je demande un congé ?',
  answer: 'Tu fais ta demande auprès de ton manager.',
  toolCalls: [] as string[],
  hasHistory: false,
  requesterNames: ['Awa Traoré'],
};
const entry = (answer: string, question = 'Comment je demande un congé ?'): CachedAnswer => ({
  id: answer,
  scope: 's',
  question,
  embedding: [1],
  answer,
  hits: 0,
  expiresAt: new Date('2027-01-01'),
});

describe('mode', () => {
  it('éteint par défaut et pour toute valeur inconnue', () => {
    expect(semanticCacheMode({})).toBe('off');
    expect(semanticCacheMode({ SEMANTIC_CACHE: 'oui' })).toBe('off');
    expect(semanticCacheMode({ SEMANTIC_CACHE: ' Shadow ' })).toBe('shadow');
    expect(semanticCacheMode({ SEMANTIC_CACHE: 'on' })).toBe('on');
  });
});

describe('admission', () => {
  it('accepte une question d’accueil intemporelle', () => {
    expect(admissionRefusal(ok)).toBeUndefined();
  });

  it.each([
    ['tool_used', { toolCalls: ['getEmployeeProfile'] }],
    ['tool_used', { toolCalls: null }],
    ['engaged_thread', { hasHistory: true }],
    ['size', { answer: '' }],
    ['size', { answer: 'x'.repeat(1600) }],
    ['identity', { question: 'Écris à jean@example.com' }],
    ['identity', { answer: 'Voir <@U123>' }],
    ['digits', { question: 'Combien de jours en 2027 ?' }],
    ['digits', { answer: 'Le 12/03 tu reçois ton badge.' }],
    ['time_word', { question: 'Qui est là aujourd’hui ?' }],
    ['time_word', { answer: 'On voit cela vendredi.' }],
    ['requester_name', { answer: 'Awa, ta demande est notée.' }],
  ])('refuse : %s', (reason, over) => {
    expect(admissionRefusal({ ...ok, ...over })).toBe(reason);
  });
});

describe('vérification des faits', () => {
  it('accepte une reformulation sans nombre, nom propre ni négation changés', () => {
    expect(sameFacts('Comment demander un congé ?', 'Comment je demande un congé ?')).toBe(true);
  });
  it('refuse un nombre différent', () => {
    expect(sameFacts('Combien coûte 5 jours ?', 'Combien coûte 6 jours ?')).toBe(false);
  });
  it('refuse un nom propre différent', () => {
    expect(sameFacts('Qui gère Slack ?', 'Qui gère Notion ?')).toBe(false);
  });
  it('refuse une négation ajoutée', () => {
    expect(sameFacts('Je peux télétravailler', 'Je ne peux pas télétravailler')).toBe(false);
  });
});

describe('décision', () => {
  it('vide, sous le seuil, ambigu, faits différents, hit', () => {
    const q = 'Comment je demande un congé ?';
    expect(decideMatch(q, [])).toMatchObject({ kind: 'miss', reason: 'empty' });
    expect(decideMatch(q, [{ entry: entry('a'), similarity: 0.9 }])).toMatchObject({
      reason: 'below_threshold',
    });
    expect(
      decideMatch(q, [
        { entry: entry('a'), similarity: 0.95 },
        { entry: entry('b'), similarity: 0.94 },
      ]),
    ).toMatchObject({ reason: 'ambiguous' });
    expect(
      decideMatch(q, [
        { entry: entry('a', 'Comment je ne demande pas un congé ?'), similarity: 0.96 },
      ]),
    ).toMatchObject({ reason: 'facts_differ' });
    expect(decideMatch(q, [{ entry: entry('a'), similarity: 0.95 }])).toMatchObject({
      kind: 'hit',
    });
  });
  it('deux voisins de même réponse ne rendent pas ambigu', () => {
    const q = 'Comment je demande un congé ?';
    const result = decideMatch(q, [
      { entry: { ...entry('a'), id: '1' }, similarity: 0.95 },
      { entry: { ...entry('a'), id: '2' }, similarity: 0.94 },
    ]);
    expect(result.kind).toBe('hit');
  });
});

describe('normalisation et recouvrement', () => {
  it('plie accents, casse et ponctuation', () => {
    expect(normalizeQuestion('  Où EST   le Wi-Fi ?! ')).toBe('ou est le wi fi');
  });
  it('mesure le recouvrement de deux réponses', () => {
    expect(
      answerOverlap('tu demandes ton congé au manager', 'tu demandes ton congé au manager'),
    ).toBe(1);
    expect(answerOverlap('alpha beta gamma', 'delta epsilon zeta')).toBe(0);
  });
});
