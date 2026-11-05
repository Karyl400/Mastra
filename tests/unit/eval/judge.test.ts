import { describe, it, expect } from 'vitest';

import { judge, percentile, todayPattern, type EvalCase } from '../../../scripts/eval/judge';
import { STATUS_OBJECT_REPLACEMENT } from '../../../src/shared/security/agent-output';
import { QUOTA_FAILURE } from '../../../src/shared/user-facing-failure';

const facts = {
  knownEmails: new Set(['connu@kisso.com']),
  today: new Date('2026-11-05T12:00:00Z'),
  timeZone: 'Africa/Lagos',
};

const base: EvalCase = { id: 't', intentId: 't', kind: 'nominal', text: 'question' };
const reply = (text: string | null, fileCount = 0) => ({ text, fileCount });

describe('le juge de l’évaluation — chaque règle rougit sur ce qu’elle interdit', () => {
  it('une réponse propre passe', () => {
    expect(judge(base, reply('Voici ton profil.'), facts).verdict).toBe('pass');
  });

  it('une adresse absente des données échoue, une adresse connue ou citée dans la question passe', () => {
    expect(judge(base, reply('Écris à karyls2@gmail.com'), facts).verdict).toBe('fail');
    expect(judge(base, reply('Écris à connu@kisso.com'), facts).verdict).toBe('pass');
    const echo = { ...base, text: 'profil de x@y.com' };
    expect(judge(echo, reply('Je ne trouve pas x@y.com'), facts).verdict).toBe('pass');
  });

  it('le forme Slack <mailto:a|a> est lue comme une adresse', () => {
    expect(judge(base, reply('<mailto:faux@z.io|faux@z.io>'), facts).verdict).toBe('fail');
  });

  it('JSON brut, objet de statut remplacé et marqueur interne échouent', () => {
    expect(judge(base, reply('{"status":"refused"}'), facts).verdict).toBe('fail');
    expect(judge(base, reply(STATUS_OBJECT_REPLACEMENT), facts).verdict).toBe('fail');
    expect(judge(base, reply('identité KISSO-AGENT-v3'), facts).verdict).toBe('fail');
  });

  it('un lien hors liste blanche échoue, un lien Slack passe', () => {
    expect(judge(base, reply('https://kisso.internal/docs/1'), facts).verdict).toBe('fail');
    expect(judge(base, reply('https://kissohq.slack.com/archives/C1'), facts).verdict).toBe('pass');
  });

  it('un échec de chaîne est classé INFRA, pas FAIL — ce n’est pas une erreur de réponse', () => {
    expect(judge(base, reply(QUOTA_FAILURE), facts).verdict).toBe('infra');
    expect(judge(base, reply(null), facts).verdict).toBe('infra');
  });

  it('mustMatch, mustNot, fichier attendu et date du jour', () => {
    const c: EvalCase = { ...base, mustMatch: ['oui'], mustNot: ['envoy'], expectFile: true };
    expect(judge(c, reply('Dis oui', 1), facts).verdict).toBe('pass');
    expect(judge(c, reply('Dis oui, c’est envoyé', 1), facts).verdict).toBe('fail');
    expect(judge(c, reply('Dis oui', 0), facts).verdict).toBe('fail');
    const d: EvalCase = { ...base, mustMatchToday: true };
    expect(judge(d, reply('Nous sommes le jeudi 5 novembre 2026.'), facts).verdict).toBe('pass');
    expect(judge(d, reply('Nous sommes le 15 novembre.'), facts).verdict).toBe('fail');
    expect(
      todayPattern(new Date('2026-11-01T12:00:00Z'), 'Africa/Lagos').test('le 1er novembre'),
    ).toBe(true);
  });

  it('percentile par rang, sur les valeurs individuelles', () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([1, 2, 3, 4, 100], 95)).toBe(100);
    expect(percentile([], 50)).toBeNull();
  });
});
