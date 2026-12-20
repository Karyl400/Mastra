import { registerApiRoute } from '@mastra/core/server';

import { DrizzleRecruitmentFactsRepository } from '../../features/dashboard/infrastructure/repositories/recruitment/drizzle-recruitment-facts.repository';
import type { RecruitmentFactsRepository } from '../../features/dashboard/domain/recruitment/recruitment-facts';
import { buildRecruitmentSnapshot } from '../../features/dashboard/domain/recruitment/recruitment-snapshot';
import { logger } from '../../shared/logger';
import { authorizeDashboard } from '../dashboard.route';
import { RECRUITMENT_PAGE, RECRUITMENT_PAGE_POLICY } from './recruitment-page';

export const RECRUITMENT_PATH = '/dashboard/recruitment';

export const RECRUITMENT_METRICS_PATH = '/dashboard/recruitment/metrics';

let repository: RecruitmentFactsRepository | null = null;

async function readBody(now: Date) {
  try {
    repository ??= new DrizzleRecruitmentFactsRepository();
    const facts = await repository.readFacts(now);
    return {
      ok: true,
      at: now.toISOString(),
      unreadableTables: facts.unreadableTables,
      metrics: buildRecruitmentSnapshot(facts),
      upcomingPerDay: facts.upcomingPerDay,
    };
  } catch (error) {
    logger.error('Lecture du tableau de bord du recrutement impossible', { error });
    return null;
  }
}

export const recruitmentPageRoute = registerApiRoute(RECRUITMENT_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Tableau de bord du recrutement, la coquille sans aucune donnée',
    tags: ['dashboard'],
    responses: { 200: { description: 'Page servie' } },
  },
  handler: (c) =>
    c.newResponse(RECRUITMENT_PAGE, 200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': RECRUITMENT_PAGE_POLICY,
    }),
});

export const recruitmentMetricsRoute = registerApiRoute(RECRUITMENT_METRICS_PATH, {
  method: 'GET',
  requiresAuth: false,
  openapi: {
    summary: 'Les mesures du recrutement',
    tags: ['dashboard'],
    responses: { 200: { description: 'Instantané' }, 401: { description: 'Jeton faux' } },
  },
  handler: async (c) => {
    const verdict = authorizeDashboard(
      c.req.header('authorization'),
      process.env.DASHBOARD_TOKEN,
      'recruitment',
    );
    if (!verdict.ok) {
      logger.warn('Tableau de bord du recrutement refusé', { reason: verdict.reason });
      return c.json({ ok: false, reason: verdict.reason }, verdict.status);
    }
    const body = await readBody(new Date());
    return body ? c.json(body) : c.json({ ok: false, reason: 'facts_unavailable' }, 503);
  },
});
