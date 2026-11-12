import { describe, it, expect } from 'vitest';

import {
  DEFAULT_FILTERS,
  activeDimensions,
  parseFilters,
} from '../../../src/features/observability/domain/services/fact-filters';
import { filterFacts } from '../../../src/features/observability/domain/services/fact-filtering';
import { emptyFacts, runFact } from '../../helpers/observability-facts';

const AGENTS = ['onboardingOrchestrator', 'knowledgeAgent'];

describe('parseFilters', () => {
  it('rend les défauts sans paramètre', () => {
    expect(parseFilters({}, AGENTS)).toEqual({ ok: true, filters: DEFAULT_FILTERS });
  });

  it('accepte les valeurs connues', () => {
    expect(
      parseFilters(
        { window: '24h', agent: 'knowledgeAgent', link: 'gemini', surface: 'dm' },
        AGENTS,
      ),
    ).toEqual({
      ok: true,
      filters: { window: '24h', agent: 'knowledgeAgent', link: 'gemini', surface: 'dm' },
    });
  });

  it.each([
    [{ window: '30d' }, 'window'],
    [{ agent: 'xxx' }, 'agent'],
    [{ link: 'openai' }, 'link'],
    [{ surface: 'mpim' }, 'surface'],
  ])('refuse %o sans repli silencieux', (query, invalid) => {
    expect(parseFilters(query, AGENTS)).toEqual({ ok: false, invalid });
  });
});

describe('filterFacts', () => {
  const facts = emptyFacts({
    runs: [
      runFact({ agentId: 'knowledgeAgent', servedLink: 'google', surface: 'dm' }),
      runFact({ agentId: 'onboardingOrchestrator', servedLink: 'groq', surface: 'channel' }),
      runFact({ agentId: 'knowledgeAgent', servedLink: 'groq', surface: null, stage2: false }),
    ],
    shortCircuits: [
      { at: 1, kind: 'bare_greeting', surface: 'dm', durationMs: 5 },
      { at: 2, kind: 'bare_greeting', surface: 'channel', durationMs: 5 },
    ],
  });

  it('agent, maillon et surface se cumulent', () => {
    const out = filterFacts(facts, { ...DEFAULT_FILTERS, agent: 'knowledgeAgent', link: 'gemini' });
    expect(out.runs).toHaveLength(1);
  });

  it('la surface filtre aussi les court-circuits, et écarte les lignes sans surface', () => {
    const out = filterFacts(facts, { ...DEFAULT_FILTERS, surface: 'dm' });
    expect(out.runs).toHaveLength(1);
    expect(out.shortCircuits).toHaveLength(1);
  });

  it('aucun filtre actif : les faits sortent tels quels', () => {
    expect(filterFacts(facts, DEFAULT_FILTERS)).toBe(facts);
    expect(activeDimensions(DEFAULT_FILTERS)).toEqual([]);
    expect(activeDimensions({ ...DEFAULT_FILTERS, link: 'groq', surface: 'dm' })).toEqual([
      'link',
      'surface',
    ]);
  });
});
