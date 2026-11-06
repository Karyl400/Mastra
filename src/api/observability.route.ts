import { registerApiRoute } from '@mastra/core/server';

import { DrizzleObservabilityFactsRepository } from '../features/observability/infrastructure/repositories/drizzle-observability-facts.repository';
import { buildObservabilitySnapshot } from '../features/observability/domain/services/observability-snapshot';
import type { ObservabilityFactsRepository } from '../features/observability/domain/ports/observability-facts.repository';
import { logger } from '../shared/logger';
import { authorizeDashboard } from './dashboard.route';
import { OBSERVABILITY_PAGE } from './observability-page';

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
      401: { description: 'Jeton absent ou faux' },
      503: { description: 'DASHBOARD_TOKEN non configuré' },
    },
  },
  handler: async (c) => {
    const verdict = authorizeDashboard(c.req.header('authorization'), process.env.DASHBOARD_TOKEN);
    if (!verdict.ok) {
      logger.warn('Observabilité refusée', { reason: verdict.reason });
      return c.json({ ok: false, reason: verdict.reason }, verdict.status);
    }
    const now = new Date();
    try {
      const facts = await getRepository().readFacts(now);
      return c.json({
        ok: true,
        at: now.toISOString(),
        unreadableTables: facts.unreadableTables,
        ...buildObservabilitySnapshot(facts, {
          now: now.getTime(),
          deploymentCommit: readDeploymentCommit(),
        }),
      });
    } catch (error) {
      logger.error('Lecture de l’observabilité impossible', { error });
      return c.json({ ok: false, reason: 'facts_unavailable' }, 503);
    }
  },
});
