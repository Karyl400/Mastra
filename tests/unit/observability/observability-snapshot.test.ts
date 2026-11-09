import { describe, it, expect } from 'vitest';

import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, runFact, NOW, HOUR } from '../../helpers/observability-facts';
import type { ObservabilityFacts } from '../../../src/features/observability/domain/ports/observability-facts.repository';

const run = runFact;
const EMPTY = emptyFacts();

function reading(facts: ObservabilityFacts, id: string, commit: string | null = null) {
  const snap = buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: commit });
  return snap.signals.find((s) => s.definition.id === id)!.reading;
}

describe('buildObservabilitySnapshot', () => {
  it('base vide : rien encore, jamais zéro vert', () => {
    expect(reading(EMPTY, 'latency_e2e').state).toBe('no_data_yet');
    expect(reading(EMPTY, 'model_health').state).toBe('no_data_yet');
    expect(reading(EMPTY, 'last_cron').state).toBe('no_data_yet');
  });

  it('p95 sur 4 runs : échantillon insuffisant', () => {
    const r = reading({ ...EMPTY, runs: [run(), run(), run(), run()] }, 'latency_e2e');
    expect(r.state).toBe('insufficient_sample');
    expect(r.n).toBe(4);
  });

  it('p95 au-dessus de 25 s sur 20 runs : critique, avec histogramme', () => {
    const runs = [
      ...Array(18)
        .fill(0)
        .map(() => run()),
      run({ durationMs: 30000 }),
      run({ durationMs: 31000 }),
    ];
    const r = reading({ ...EMPTY, runs }, 'latency_e2e');
    expect(r.state).toBe('critical');
    expect(r.histogram?.at(-1)?.count).toBe(2);
  });

  it('Mistral au-dessus de 20 % : critique', () => {
    const runs = [
      ...Array(15)
        .fill(0)
        .map(() => run()),
      ...Array(5)
        .fill(0)
        .map(() => run({ servedLink: 'mistral' })),
    ];
    expect(reading({ ...EMPTY, runs }, 'served_by_mix').state).toBe('critical');
  });

  it('les lignes sans servedLink (anciennes) ne comptent pas comme inconnues', () => {
    const runs = [
      ...Array(10)
        .fill(0)
        .map(() => run({ servedLink: null })),
      run({ servedLink: 'unknown' }),
    ];
    const r = reading({ ...EMPTY, runs }, 'served_by_unknown');
    expect(r.n).toBe(1);
  });

  it('un maillon KO à la dernière sonde : attention ; deux : critique', () => {
    const health = (oks: boolean[]) => [
      { at: NOW - HOUR, links: oks.map((ok, i) => ({ id: `m${i}`, ok, ms: 1 })) },
    ];
    expect(reading({ ...EMPTY, health: health([true, true, false]) }, 'model_health').state).toBe(
      'warn',
    );
    expect(reading({ ...EMPTY, health: health([true, false, false]) }, 'model_health').state).toBe(
      'critical',
    );
  });

  it('cron vieux de 30 h : attention', () => {
    const dispatch = [{ at: NOW - 30 * HOUR, due: 0, sent: 0, failed: 0, skipped: 0, stale: 0 }];
    expect(reading({ ...EMPTY, dispatch }, 'last_cron').state).toBe('warn');
  });

  it('rappel bloqué : critique', () => {
    expect(reading({ ...EMPTY, strandedReminders: 1 }, 'reminders').state).toBe('critical');
  });

  it('commit déployé absent : non mesuré', () => {
    expect(reading(EMPTY, 'deployment_commit').state).toBe('not_measured');
    expect(reading(EMPTY, 'deployment_commit', 'abc1234def').value).toBe('abc1234');
  });

  it('risque résiduel : toujours nommé', () => {
    expect(reading(EMPTY, 'residual_risk').state).toBe('warn');
  });

  it('aucune clé de contenu dans le JSON produit (spec §7)', () => {
    const snap = buildObservabilitySnapshot(
      { ...EMPTY, runs: [run()] },
      { now: NOW, deploymentCommit: null },
    );
    const json = JSON.stringify(snap);
    for (const key of ['"text":', '"content":', '"body":', '"email":', '"user":', '"prompt":']) {
      expect(json).not.toContain(key);
    }
  });

  it('aucune clé de contenu, sur un instantané de l’étape 2 complet', () => {
    const facts = emptyFacts({
      runs: [
        runFact({
          toolSpans: [{ tool: 'findExpertise', durationMs: 4, outcome: 'ok' }],
          failedLinks: [{ link: 'groq', status: 429, kind: 'quota' }],
        }),
      ],
      shortCircuits: [{ at: NOW - 1, kind: 'distress', surface: 'dm', durationMs: 3 }],
      authzDenied: [{ at: NOW - 1, surface: 'channel' }],
    });
    const json = JSON.stringify(
      buildObservabilitySnapshot(facts, { now: NOW, deploymentCommit: 'abc1234' }),
    );
    for (const key of ['text', 'content', 'body', 'email', 'user', 'prompt']) {
      expect(json).not.toContain(`"${key}":`);
    }
    expect(json).not.toContain('aaaaaaaaaa');
  });
});
