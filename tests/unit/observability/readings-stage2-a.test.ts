import { describe, it, expect } from 'vitest';

import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, NOW, runFact } from '../../helpers/observability-facts';
import type { ObservabilityFacts } from '../../../src/features/observability/domain/ports/observability-facts.repository';

function reading(facts: ObservabilityFacts, id: string) {
  return buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: null }).signals.find(
    (s) => s.definition.id === id,
  )!.reading;
}

const many = (n: number, over: Parameters<typeof runFact>[0] = {}) =>
  Array.from({ length: n }, (_, i) => runFact({ at: NOW - (i + 1) * 60_000, ...over }));

describe('vue d’ensemble', () => {
  it('slo_answers : part sans échec technique, budget restant', () => {
    const r = reading(
      emptyFacts({ runs: [...many(19), runFact({ status: 'failure' })] }),
      'slo_answers',
    );
    expect(r.value).toBe(95);
    expect(r.state).toBe('ok');
    expect(r.detail).toMatchObject({ target: 95, budgetLeft: 0 });
  });

  it('un démenti n’est pas une panne technique', () => {
    const r = reading(
      emptyFacts({ runs: [...many(19), runFact({ status: 'failure', unsupportedClaim: true })] }),
      'slo_answers',
    );
    expect(r.value).toBe(100);
  });

  it('slo_honest : lignes anciennes seules → non mesuré, jamais 0', () => {
    expect(reading(emptyFacts({ runs: many(25, { stage2: false }) }), 'slo_honest').state).toBe(
      'not_measured',
    );
  });
});

describe('latence, tokens, qualité', () => {
  it('latency_by_link : p95 par maillon dans breakdown', () => {
    const r = reading(
      emptyFacts({
        runs: [
          ...many(10, { servedLink: 'groq', durationMs: 2000 }),
          ...many(10, { servedLink: 'google', durationMs: 8000 }),
        ],
      }),
      'latency_by_link',
    );
    expect(r.breakdown).toMatchObject({ groq: 2000, google: 8000 });
    expect(r.value).toBe(8000);
  });

  it('latency_by_link : la taille d’échantillon compte les durées mesurées', () => {
    const r = reading(
      emptyFacts({ runs: [...many(10, { durationMs: 2000 }), ...many(15, { durationMs: null })] }),
      'latency_by_link',
    );
    expect(r.n).toBe(10);
  });

  it('latency_by_agent : 25 runs dont 5 mesurés → échantillon insuffisant', () => {
    const r = reading(
      emptyFacts({ runs: [...many(5, { durationMs: 2000 }), ...many(20, { durationMs: null })] }),
      'latency_by_agent',
    );
    expect(r.state).toBe('insufficient_sample');
  });

  it('tokens_per_day_vs_quota : pourcentage du quota Groq sur 24 h', () => {
    const r = reading(
      emptyFacts({ runs: [runFact({ inputTokens: 90_000, outputTokens: 10_000 })] }),
      'tokens_per_day_vs_quota',
    );
    expect(r.value).toBe(50);
  });

  it('cache_share : tokens en cache sur tokens d’entrée', () => {
    const r = reading(
      emptyFacts({ runs: many(10, { inputTokens: 1000, cachedInputTokens: 250 }) }),
      'cache_share',
    );
    expect(r.value).toBe(25);
  });

  it('trajectory_checks : détail par règle', () => {
    const r = reading(
      emptyFacts({
        runs: [...many(18), ...many(2, { requiredTool: 'generateDocument', toolCalls: [] })],
      }),
      'trajectory_checks',
    );
    expect(r.value).toBe(10);
    expect(r.detail).toMatchObject({ requiredToolMissed: 2, tooManyCalls: 0, toolThrew: 0 });
  });

  it('ungrounded_entities : ne compte que les tours contrôlés', () => {
    const r = reading(
      emptyFacts({
        runs: [
          ...many(9, { ungrounded: { checked: 2, missing: 0 } }),
          runFact({ ungrounded: { checked: 1, missing: 1 } }),
          ...many(5),
        ],
      }),
      'ungrounded_entities',
    );
    expect(r.value).toBe(10);
    expect(r.n).toBe(10);
  });

  it('la fenêtre 24h restreint les lectures', () => {
    const facts = emptyFacts({
      runs: [runFact({ at: NOW - 60_000 }), runFact({ at: NOW - 3 * 86_400_000 })],
    });
    const wide = buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: null });
    const narrow = buildObservabilitySnapshot(facts, {
      now: NOW,
      deploymentCommit: null,
      filters: { window: '24h', agent: 'all', link: 'all', surface: 'all' },
    });
    const n = (s: typeof wide) =>
      s.signals.find((x) => x.definition.id === 'slo_answers')!.reading.n;
    expect(n(wide)).toBe(2);
    expect(n(narrow)).toBe(1);
  });
});
