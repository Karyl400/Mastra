import { describe, it, expect } from 'vitest';

import { mayPassResult } from '../../../src/shared/chain/result-passing';

describe('mayPassResult', () => {
  it('refuse une lecture de contenu non fiable vers un agent qui écrit', () => {
    expect(mayPassResult('knowledgeAgent', 'notificationAgent')).toBe(false);
    expect(mayPassResult('knowledgeAgent', 'onboardingOrchestrator')).toBe(false);
  });

  it('autorise un producteur sans lecture non fiable', () => {
    expect(mayPassResult('onboardingOrchestrator', 'notificationAgent')).toBe(true);
  });

  it('ne lève pas sur un agent inconnu', () => {
    expect(mayPassResult('inconnu', 'autre')).toBe(true);
  });
});
