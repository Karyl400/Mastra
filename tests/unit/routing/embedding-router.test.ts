import { describe, it, expect, vi } from 'vitest';

import { createEmbeddingRouter } from '../../../src/features/notification/application/services/embedding-router';
import { ROUTING_EXEMPLARS } from '../../../src/features/notification/domain/services/routing/routing-exemplars';
import type { RouteEmbedder } from '../../../src/features/notification/domain/ports/route-embedder.port';

const AGENTS = Object.keys(ROUTING_EXEMPLARS);
const TOTAL = Object.values(ROUTING_EXEMPLARS).flat().length;

function unit(index: number): number[] {
  const vector = new Array(AGENTS.length).fill(0);
  vector[index] = 1;
  return vector;
}

function embedderTowards(agent: string): RouteEmbedder {
  return {
    embed: vi.fn(async (texts: readonly string[]) =>
      texts.length === TOTAL
        ? AGENTS.flatMap((a, i) =>
            ROUTING_EXEMPLARS[a as keyof typeof ROUTING_EXEMPLARS].map(() => unit(i)),
          )
        : texts.map(() => unit(AGENTS.indexOf(agent))),
    ),
  };
}

describe('routeur par embeddings', () => {
  it('une phrase sans mot-clé suit le score d’embedding', async () => {
    const router = createEmbeddingRouter(embedderTowards('knowledgeAgent'));
    expect(await router.route('Dis-moi où en est la migration du staging')).toBe('knowledgeAgent');
  });

  it('un niveau explicite par mots-clés reste prioritaire sur l’embedding', async () => {
    const router = createEmbeddingRouter(embedderTowards('knowledgeAgent'));
    expect(await router.route('Rappelle-moi lundi à 9h de relire le contrat')).toBe(
      'notificationAgent',
    );
  });

  it('panne de l’embedding : retombe sur les mots-clés, sans lever', async () => {
    const router = createEmbeddingRouter({ embed: async () => null });
    expect(await router.route('Résume <#C0123ABCD|kisso-hq>')).toBe('knowledgeAgent');
  });

  it('erreur réseau : retombe sur les mots-clés et réessaie le tour suivant', async () => {
    const embed = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementation(embedderTowards('recruitmentAgent').embed);
    const router = createEmbeddingRouter({ embed });
    expect(await router.route('Montre-moi la fiche de Chidi')).toBe('onboardingOrchestrator');
    expect(await router.route('Quelque chose sans mot-clé du tout')).toBe('recruitmentAgent');
  });

  it('le collant tient quand l’écart de score reste sous la marge', async () => {
    const router = createEmbeddingRouter({
      embed: async (texts) =>
        texts.length === TOTAL
          ? AGENTS.flatMap((a, i) =>
              ROUTING_EXEMPLARS[a as keyof typeof ROUTING_EXEMPLARS].map(() => unit(i)),
            )
          : texts.map(() => [0.9, 0.9, 0, 0, 0]),
    });
    expect(await router.route('Oui, vas-y comme ça', 'notificationAgent')).toBe(
      'notificationAgent',
    );
  });

  it('la décision dit d’où vient le choix, avec les scores', async () => {
    const router = createEmbeddingRouter(embedderTowards('knowledgeAgent'));
    expect(await router.decide('Dis-moi où en est la migration du staging')).toMatchObject({
      agentId: 'knowledgeAgent',
      source: 'embedding',
      topAgent: 'knowledgeAgent',
      topScore: 1,
    });
    expect(await router.decide('Rappelle-moi lundi à 9h de relire le contrat')).toMatchObject({
      agentId: 'notificationAgent',
      source: 'keyword_tier',
    });
  });

  it('la décision nomme le collant et le repli', async () => {
    const sticky = createEmbeddingRouter({
      embed: async (texts) =>
        texts.length === TOTAL
          ? AGENTS.flatMap((a, i) =>
              ROUTING_EXEMPLARS[a as keyof typeof ROUTING_EXEMPLARS].map(() => unit(i)),
            )
          : texts.map(() => [0.9, 0.9, 0, 0, 0]),
    });
    expect(await sticky.decide('Oui, vas-y comme ça', 'notificationAgent')).toMatchObject({
      source: 'sticky_margin',
      stickyScore: expect.any(Number),
    });
    const down = createEmbeddingRouter({ embed: async () => null });
    expect(await down.decide('Quelque chose sans mot-clé')).toMatchObject({
      source: 'keyword_fallback',
      topScore: null,
    });
  });

  it('un résumé de canal quitte l’agent collant qui n’a pas l’outil, même à égalité de score', async () => {
    const router = createEmbeddingRouter({
      embed: async (texts) =>
        texts.length === TOTAL
          ? AGENTS.flatMap((a, i) =>
              ROUTING_EXEMPLARS[a as keyof typeof ROUTING_EXEMPLARS].map(() => unit(i)),
            )
          : texts.map(() => [0.9, 0.9, 0, 0, 0]),
    });
    expect(
      await router.decide(
        'Fais-moi le résumé de ce qui s’est dit dans #engineering-chat',
        'onboardingOrchestrator',
      ),
    ).toMatchObject({ agentId: 'knowledgeAgent', source: 'keyword_tier' });
  });
});
