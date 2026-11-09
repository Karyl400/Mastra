import { describe, it, expect } from 'vitest';

import { SIGNAL_TABS } from '../../../src/features/observability/domain/value-objects/signal';
import { SIGNAL_CATALOGUE } from '../../../src/features/observability/domain/services/signal-catalogue';

describe('catalogue — chaque signal est une fiche complète (leçon 05 §5)', () => {
  it('chaque fiche est rangée dans un onglet connu et dit par quoi on la filtre', () => {
    for (const s of SIGNAL_CATALOGUE) {
      expect(SIGNAL_TABS, s.id).toContain(s.tab);
      expect(Array.isArray(s.filterableBy), s.id).toBe(true);
      for (const d of s.filterableBy) {
        expect(['agent', 'link', 'surface'], s.id).toContain(d);
      }
    }
  });

  it('les identifiants sont uniques', () => {
    const ids = SIGNAL_CATALOGUE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('contient les 16 signaux de l’étape 1, sans doublon', () => {
    const ids = SIGNAL_CATALOGUE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(
      expect.arrayContaining(
        [
          'first_signal',
          'last_cron',
          'last_slack_event',
          'latency_breakdown',
          'latency_e2e',
          'model_health',
          'deployment_commit',
          'reclaimed_claims',
          'reminders',
          'residual_risk',
          'run_failure_rate',
          'saturation',
          'served_by_mix',
          'served_by_unknown',
          'slack_retries_vs_duplicates',
          'throughput',
        ].sort(),
      ),
    );
  });

  it.each(SIGNAL_CATALOGUE.map((s) => [s.id, s] as const))(
    '%s : question, action, propriétaire',
    (_id, s) => {
      expect(s.question.length).toBeGreaterThan(10);
      expect(s.action.length).toBeGreaterThan(0);
      expect(['manager', 'developer']).toContain(s.owner);
      expect(s.minSample).toBeGreaterThanOrEqual(0);
      expect(s.persistence).toBeGreaterThanOrEqual(1);
    },
  );

  it('tout seuil porte une justification', () => {
    for (const s of SIGNAL_CATALOGUE) {
      if (s.thresholds) {
        expect(s.thresholds.justification.length, s.id).toBeGreaterThan(15);
      }
    }
  });
});
