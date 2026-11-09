import { describe, it, expect } from 'vitest';

import { parseFilters } from '../../../src/features/observability/domain/services/fact-filters';
import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, NOW, runFact } from '../../helpers/observability-facts';
import type { ObservabilityFacts } from '../../../src/features/observability/domain/ports/observability-facts.repository';

const DAY = 86_400_000;
const HOURS = 3_600_000 * 8;

function snap(
  facts: ObservabilityFacts,
  filters?: Parameters<typeof buildObservabilitySnapshot>[1]['filters'],
) {
  return buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: null, filters });
}
const reading = (facts: ObservabilityFacts, id: string) =>
  snap(facts).signals.find((s) => s.definition.id === id)!.reading;

describe('outils', () => {
  it('appels, durée et échecs par outil', () => {
    const facts = emptyFacts({
      runs: Array.from({ length: 10 }, (_, i) =>
        runFact({
          at: NOW - i * 60_000,
          toolCalls: ['findExpertise'],
          toolSpans: [
            { tool: 'findExpertise', durationMs: 100 * (i + 1), outcome: i === 0 ? 'threw' : 'ok' },
          ],
        }),
      ),
    });
    expect(reading(facts, 'tool_calls').breakdown).toEqual({ findExpertise: 10 });
    expect(reading(facts, 'tool_latency').value).toBe(1000);
    expect(reading(facts, 'tool_failure_rate').value).toBe(10);
  });

  it('outils jamais appelés : nommés, sur 14 jours', () => {
    const r = reading(
      emptyFacts({ runs: [runFact({ toolCalls: ['findExpertise'] })] }),
      'tools_never_called',
    );
    expect(Number(r.value)).toBeGreaterThan(0);
    expect(String(r.detail?.never)).not.toContain('findExpertise');
  });
});

describe('routage', () => {
  it('paliers, défaut et matrice', () => {
    const facts = emptyFacts({
      runs: [
        ...Array.from({ length: 15 }, () => runFact({ routeTier: 'default' })),
        ...Array.from({ length: 5 }, () =>
          runFact({ routeTier: 'topic', agentId: 'knowledgeAgent' }),
        ),
      ],
    });
    expect(reading(facts, 'route_tiers').breakdown).toEqual({ default: 15, topic: 5 });
    expect(reading(facts, 'default_rate').value).toBe(75);
    expect(reading(facts, 'tier_agent_matrix').breakdown).toMatchObject({
      'default → onboardingOrchestrator': 15,
      'topic → knowledgeAgent': 5,
    });
  });
});

describe('fiabilité', () => {
  it('échecs par maillon et cause, et l’alerte Groq 400', () => {
    const facts = emptyFacts({
      runs: [
        runFact({ failedLinks: [{ link: 'groq', status: 400, kind: 'schema' }] }),
        runFact({ failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }] }),
      ],
    });
    expect(reading(facts, 'link_failures').breakdown).toEqual({
      'groq · schema': 1,
      'groq · quota': 1,
    });
    expect(reading(facts, 'groq_schema_400')).toMatchObject({ value: 1, state: 'warn' });
  });
});

describe('sans modèle', () => {
  it('la détresse sous trois s’affiche « moins de 3 »', () => {
    const facts = emptyFacts({
      shortCircuits: [
        { at: NOW - 1000, kind: 'distress', surface: 'dm', durationMs: 5 },
        { at: NOW - 2000, kind: 'bare_greeting', surface: 'dm', durationMs: 5 },
      ],
    });
    const r = reading(facts, 'short_circuit_kinds');
    expect(r.breakdown).toEqual({ distress: 'moins de 3', bare_greeting: 1 });
    expect(JSON.stringify(r)).not.toMatch(/"distress":1/);
  });
});

describe('dérive', () => {
  it('répartition par agent : semaine courante contre précédente', () => {
    const week = (agentId: string, offset: number) =>
      Array.from({ length: 20 }, (_, i) =>
        runFact({ at: NOW - offset - i * 3_600_000 * 8, agentId }),
      );
    const facts = emptyFacts({
      runs: [...week('knowledgeAgent', 0), ...week('onboardingOrchestrator', 7 * DAY)],
    });
    const r = reading(facts, 'drift_agent_mix');
    expect(r.value).toBeCloseTo(1);
    expect(r.state).toBe('critical');
  });

  it('échantillon insuffisant de chaque côté → gris', () => {
    expect(reading(emptyFacts({ runs: [runFact()] }), 'drift_latency').state).toBe(
      'insufficient_sample',
    );
  });
});

describe('instantané filtré', () => {
  const facts = emptyFacts({
    runs: [runFact({ agentId: 'knowledgeAgent' }), runFact({ agentId: 'onboardingOrchestrator' })],
    health: [{ at: NOW - 1000, links: [{ id: 'groq', ok: true, ms: 100 }] }],
  });

  it('écho des filtres, agents et maillons présents, comptes de faits', () => {
    const s = snap(facts, { window: '7d', agent: 'knowledgeAgent', link: 'all', surface: 'all' });
    expect(s.filters.agent).toBe('knowledgeAgent');
    expect(s.available.agents).toEqual(['knowledgeAgent', 'onboardingOrchestrator']);
    expect(s.available.links).toEqual(['groq']);
    expect(s.facts).toMatchObject({ read: 0, truncated: false, notMeasured: 0 });
  });

  it('une fiche qui ne se filtre pas par agent est calculée sur l’ensemble et marquée', () => {
    const s = snap(facts, { window: '7d', agent: 'knowledgeAgent', link: 'all', surface: 'all' });
    const health = s.signals.find((x) => x.definition.id === 'model_health')!.reading;
    expect(health.unfiltered).toEqual(['agent']);
    const answers = s.signals.find((x) => x.definition.id === 'runs_by_surface')!.reading;
    expect(answers.unfiltered).toBeUndefined();
  });
});

describe('correctifs du tour 1', () => {
  const old = { toolCalls: null, toolSpans: null, stage2: false, threadKey: null };
  it('outils jamais appelés : lignes anciennes → non mesuré', () => {
    expect(reading(emptyFacts({ runs: [runFact(old)] }), 'tools_never_called').state).toBe(
      'not_measured',
    );
    expect(reading(emptyFacts(), 'tools_never_called').state).toBe('no_data_yet');
  });

  it('available.links ne porte que des valeurs acceptées par parseFilters', () => {
    const s = snap(emptyFacts({ runs: [runFact({ servedLink: 'google' })] }));
    expect(s.available.links).toContain('gemini');
    expect(parseFilters({ link: s.available.links[0] }, []).ok).toBe(true);
  });

  it('dérive : n compte les lignes portant la valeur', () => {
    const side = (offset: number) =>
      Array.from({ length: 20 }, (_, i) =>
        runFact({ at: NOW - offset - i * HOURS, inputTokens: i < 3 ? 100 : null }),
      );
    const r = reading(emptyFacts({ runs: [...side(0), ...side(7 * DAY)] }), 'drift_tokens');
    expect(r.state).toBe('insufficient_sample');
    expect(r.n).toBe(3);
  });

  it('la détresse masquée ne se déduit pas de la valeur', () => {
    const facts = emptyFacts({
      shortCircuits: [
        { at: NOW - 1000, kind: 'distress', surface: 'dm', durationMs: 5 },
        { at: NOW - 2000, kind: 'bare_greeting', surface: 'dm', durationMs: 5 },
      ],
    });
    const r = reading(facts, 'short_circuit_kinds');
    const visible = Object.values(r.breakdown ?? {}).filter(
      (v) => typeof v === 'number',
    ) as number[];
    expect(Number(r.value) - visible.reduce((a, b) => a + b, 0)).toBe(0);
    expect(r.detail).toEqual({ masked: 'oui' });
  });

  it('la détresse masquée n’entre dans aucun autre compte publié', () => {
    const facts = emptyFacts({
      runs: [runFact({ at: NOW - 3000 })],
      shortCircuits: [
        { at: NOW - 1000, kind: 'distress', surface: 'dm', durationMs: 5 },
        { at: NOW - 2000, kind: 'bare_greeting', surface: 'dm', durationMs: 5 },
      ],
    });
    expect(reading(facts, 'short_circuit_share').n).toBe(2);
    expect(reading(facts, 'saved_tokens').n).toBe(1);
  });
});
