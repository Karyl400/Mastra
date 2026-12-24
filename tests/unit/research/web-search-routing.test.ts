import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainRoute } from '../../../src/features/notification/domain/services/agent-routing';

describe('routage vers researchAgent', () => {
  it.each([
    'cherche sur internet le préavis légal au Bénin',
    'fais une recherche web sur les salaires dev',
    'trouve-moi ça sur le web',
    'regarde sur google la durée d’une période d’essai',
  ])('route « %s » vers researchAgent quand la recherche est allumée', (text) => {
    const route = routeWith(true, text, undefined);
    expect(route.agentId).toBe('researchAgent');
    expect(route.requiredTool).toBe('searchWeb');
  });

  it('ne route RIEN vers researchAgent quand la recherche est éteinte', () => {
    expect(routeWith(false, 'cherche sur internet le préavis', undefined).agentId).not.toBe(
      'researchAgent',
    );
  });

  it('ignore un fil collé à researchAgent quand la recherche est éteinte', () => {
    expect(routeWith(false, 'et en France ?', 'researchAgent').agentId).toBe(
      'onboardingOrchestrator',
    );
  });

  it('garde le fil collé quand la recherche est allumée', () => {
    expect(routeWith(true, 'et en France ?', 'researchAgent').agentId).toBe('researchAgent');
  });

  it('ne détourne pas les demandes courantes', () => {
    for (const text of ['crée un employé', 'envoie un email à Awa', 'résume #kisso-hq']) {
      expect(routeWith(true, text, undefined).agentId).not.toBe('researchAgent');
    }
  });
});

function routeWith(enabled: boolean, text: string, sticky?: string) {
  vi.stubEnv('WEB_SEARCH', enabled ? 'on' : 'off');
  vi.stubEnv('SEARXNG_URL', 'http://searxng.local');
  return explainRoute(text, sticky);
}

afterEach(() => {
  vi.unstubAllEnvs();
});
