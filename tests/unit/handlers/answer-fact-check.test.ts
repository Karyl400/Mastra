import { describe, it, expect } from 'vitest';

import {
  answerEvidence,
  checkAnswerFacts,
} from '../../../src/features/notification/infrastructure/handlers/answer-fact-check';
import { readTraceEvidence } from '../../../src/infrastructure/agent-runtimes/mastra/read-response';
import { UNVERIFIED_EMAIL_PLACEHOLDER } from '../../../src/features/notification/domain/services/email-fact-check';

const sources = {
  userText: 'profil de demande@kisso.com',
  history: [{ content: 'tour précédent : ancien@kisso.com' }],
  identityEmail: 'moi@kisso.com',
  pinnedFacts: ['mon adresse perso est perso@gmail.com'],
};

const ctx = { agentId: 'onboardingOrchestrator', channel: 'D1' };

describe('preuves du contrôle factuel — d’où une adresse a le droit de venir', () => {
  it('résultats d’outils, message, historique, identité et faits épinglés comptent tous', () => {
    const response = {
      steps: [{ toolResults: [{ payload: { result: { email: 'outil@kisso.com' } } }] }],
    };
    const evidence = answerEvidence(readTraceEvidence(response), sources);
    const answer =
      'outil@kisso.com demande@kisso.com ancien@kisso.com moi@kisso.com perso@gmail.com';
    expect(checkAnswerFacts(answer, evidence, ctx)).toBe(answer);
  });

  it('une adresse qu’aucune source ne porte est retirée', () => {
    const evidence = answerEvidence(readTraceEvidence({ steps: [] }), sources);
    expect(checkAnswerFacts('Écris à karyls2@gmail.com', evidence, ctx)).toBe(
      `Écris à ${UNVERIFIED_EMAIL_PLACEHOLDER}`,
    );
  });

  it('trace illisible : null, et aucune adresse n’est retirée', () => {
    expect(answerEvidence(readTraceEvidence({ text: 'x' }), sources)).toBeNull();
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(answerEvidence(readTraceEvidence({ steps: circular }), sources)).toBeNull();
    expect(checkAnswerFacts('x@y.com', null, ctx)).toBe('x@y.com');
  });
});
