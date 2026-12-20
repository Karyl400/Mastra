import { KNOWN_AGENT_IDS } from '../features/notification/domain/services/agent-routing';
import { parseFilters } from '../features/observability/domain/services/fact-filters';
import { buildObservabilitySnapshot } from '../features/observability/domain/services/observability-snapshot';
import type {
  ObservabilityFacts,
  ObservabilityFactsRepository,
} from '../features/observability/domain/ports/observability-facts.repository';
import { logger } from '../shared/logger';
import { authorizeDashboard } from './dashboard.route';

export const FACTS_TTL_MS = 30_000;

let cache: { at: number; facts: ObservabilityFacts } | null = null;

export function resetFactsCache(): void {
  cache = null;
}

export interface ServeInput {
  readonly authorization: string | undefined;
  readonly token: string | undefined;
  readonly query: Readonly<Record<string, string | undefined>>;
  readonly now: Date;
  readonly repository: ObservabilityFactsRepository;
  readonly deploymentCommit: string | null;
}

async function factsAt(now: Date, repository: ObservabilityFactsRepository) {
  if (cache && now.getTime() - cache.at < FACTS_TTL_MS) {
    return cache.facts;
  }
  const facts = await repository.readFacts(now);
  cache = { at: now.getTime(), facts };
  return facts;
}

export async function serveSignals(
  input: ServeInput,
): Promise<{ status: 200 | 400 | 401 | 403 | 503; body: Record<string, unknown> }> {
  const verdict = authorizeDashboard(input.authorization, input.token, 'observability');
  if (!verdict.ok) {
    logger.warn('Observabilité refusée', { reason: verdict.reason });
    return { status: verdict.status, body: { ok: false, reason: verdict.reason } };
  }
  const parsed = parseFilters(input.query, [...KNOWN_AGENT_IDS]);
  if (!parsed.ok) {
    return { status: 400, body: { ok: false, reason: 'invalid_filter', filter: parsed.invalid } };
  }
  try {
    const facts = await factsAt(input.now, input.repository);
    return {
      status: 200,
      body: {
        ok: true,
        at: input.now.toISOString(),
        unreadableTables: facts.unreadableTables,
        ...buildObservabilitySnapshot(facts, {
          now: input.now.getTime(),
          deploymentCommit: input.deploymentCommit,
          filters: parsed.filters,
        }),
      },
    };
  } catch (error) {
    logger.error('Lecture de l’observabilité impossible', { error });
    return { status: 503, body: { ok: false, reason: 'facts_unavailable' } };
  }
}
