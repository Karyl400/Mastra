import { describe, it, expect, vi, afterEach } from 'vitest';

import {
  keywordRouter,
  type EmbeddingRouter,
} from '../../../src/features/notification/application/services/embedding-router';
import { withShadow } from '../../../src/features/notification/application/services/shadow-router';
import {
  buildSemanticRouterFromEnv,
  createLocalRouteEmbedder,
  semanticRoutingMode,
} from '../../../src/features/notification/infrastructure/providers/local-route-embedder';
import { decideHybridRoute } from '../../../src/features/notification/domain/services/routing/hybrid-route';
import { ROUTING_EXEMPLARS } from '../../../src/features/notification/domain/services/routing/routing-exemplars';

const decision = (agentId: string) => ({
  agentId,
  source: 'embedding' as const,
  topAgent: agentId,
  topScore: 0.9,
  stickyScore: null,
});

const router = (agentId: string): EmbeddingRouter => ({
  decide: async () => decision(agentId),
  route: async () => agentId,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('SEMANTIC_ROUTING', () => {
  it('éteint par défaut et sur toute valeur inconnue', () => {
    expect(semanticRoutingMode(undefined)).toBe('off');
    expect(semanticRoutingMode('yes')).toBe('off');
    expect(semanticRoutingMode('shadow')).toBe('shadow');
    expect(semanticRoutingMode('on')).toBe('on');
    expect(buildSemanticRouterFromEnv(keywordRouter, 'off')).toBeUndefined();
  });

  it('shadow : la route gardée est celle des mots-clés, jamais celle de l’embedding', async () => {
    const shadow = withShadow(router('onboardingOrchestrator'), router('researchAgent'));
    expect((await shadow.decide('bonjour')).agentId).toBe('onboardingOrchestrator');
    expect(await shadow.route('bonjour')).toBe('onboardingOrchestrator');
  });

  it('shadow : une panne de l’embedding ne casse pas la route gardée', async () => {
    const broken: EmbeddingRouter = {
      decide: async () => {
        throw new Error('boom');
      },
      route: async () => 'x',
    };
    const shadow = withShadow(router('knowledgeAgent'), broken);
    expect((await shadow.decide('salut')).agentId).toBe('knowledgeAgent');
  });

  it('l’embedder local rend null au lieu de lever', async () => {
    const embedder = createLocalRouteEmbedder({
      embed: async () => {
        throw new Error('no model');
      },
    });
    expect(await embedder.embed(['a'])).toBeNull();
  });
});

describe('researchAgent dans le routage hybride', () => {
  const agents = Object.keys(ROUTING_EXEMPLARS);
  const scores = Object.fromEntries(agents.map((a) => [a, a === 'researchAgent' ? 0.95 : 0.5]));

  it('n’est jamais choisi quand la recherche web est éteinte', () => {
    vi.stubEnv('WEB_SEARCH', '');
    vi.stubEnv('SEARXNG_URL', '');
    const out = decideHybridRoute('Cherche la météo à Cotonou', scores as never);
    expect(out.agentId).not.toBe('researchAgent');
  });

  it('est choisi sur une phrase sans mot-clé quand la recherche web est allumée', () => {
    vi.stubEnv('WEB_SEARCH', 'on');
    vi.stubEnv('SEARXNG_URL', 'http://searxng:8080');
    const out = decideHybridRoute('Cherche la météo à Cotonou', scores as never);
    expect(out.agentId).toBe('researchAgent');
  });
});
