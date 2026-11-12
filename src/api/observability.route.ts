import { registerApiRoute } from '@mastra/core/server';

import { DrizzleObservabilityFactsRepository } from '../features/observability/infrastructure/repositories/drizzle-observability-facts.repository';
import type { ObservabilityFactsRepository } from '../features/observability/domain/ports/observability-facts.repository';
import { OBSERVABILITY_PAGE, OBSERVABILITY_PAGE_POLICY } from './observability-page';
import { serveSignals } from './observability-serve';

export const OBSERVABILITY_PATH = '/observability';

export const OBSERVABILITY_SIGNALS_PATH = '/observability/signals';

export function readDeploymentCommit(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.VERCEL_GIT_COMMIT_SHA?.trim() || null;
}

let repository: ObservabilityFactsRepository | null = null;

function getRepository(): ObservabilityFactsRepository {
  repository ??= new DrizzleObservabilityFactsRepository();
  return repository;
}

export const observabilityPageRoute = registerApiRoute(OBSERVABILITY_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Observabilité — la coquille, sans aucune donnée',
    description: 'Sert la page. Les signaux sont demandés ensuite par le navigateur avec un jeton.',
    tags: ['observability'],
    responses: { 200: { description: 'Page servie' } },
  },
  handler: (c) =>
    c.newResponse(OBSERVABILITY_PAGE, 200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': OBSERVABILITY_PAGE_POLICY,
    }),
});

export const observabilitySignalsRoute = registerApiRoute(OBSERVABILITY_SIGNALS_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Les signaux d’observabilité',
    description: 'Lecture seule, aucun appel de modèle, aucun contenu de message.',
    tags: ['observability'],
    responses: {
      200: { description: 'Instantané' },
      400: { description: 'Filtre inconnu' },
      401: { description: 'Jeton absent ou faux' },
      503: { description: 'DASHBOARD_TOKEN non configuré' },
    },
  },
  handler: async (c) => {
    const result = await serveSignals({
      authorization: c.req.header('authorization'),
      token: process.env.DASHBOARD_TOKEN,
      query: c.req.query(),
      now: new Date(),
      repository: getRepository(),
      deploymentCommit: readDeploymentCommit(),
    });
    return c.json(result.body, result.status, { 'cache-control': 'no-store' });
  },
});
