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

  it('contient exactement les 62 signaux, sans doublon', () => {
    const ids = SIGNAL_CATALOGUE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual([
      'acting_vs_read',
      'authz_denied',
      'cache_share',
      'default_rate',
      'delivery_promises',
      'deployment_commit',
      'drift_agent_mix',
      'drift_latency',
      'drift_tokens',
      'equivalent_cost',
      'fallbacks_per_turn',
      'first_signal',
      'groq_schema_400',
      'last_cron',
      'last_slack_event',
      'latency_breakdown',
      'latency_by_agent',
      'latency_by_link',
      'latency_e2e',
      'link_failures',
      'misroute_rate',
      'model_health',
      'rate_limited',
      'reclaimed_claims',
      'redacted_markers',
      'reminders',
      'rephrasings',
      'residual_risk',
      'route_tiers',
      'run_failure_rate',
      'runs_by_agent',
      'runs_by_role',
      'runs_by_surface',
      'saturation',
      'saved_tokens',
      'security_blocks',
      'served_by_mix',
      'served_by_unknown',
      'short_circuit_kinds',
      'short_circuit_share',
      'slack_retries_vs_duplicates',
      'slo_answers',
      'slo_fast',
      'slo_honest',
      'slo_right_agent',
      'steps_per_turn',
      'sticky_override_rate',
      'throughput',
      'tier_agent_matrix',
      'tokens_per_day_vs_quota',
      'tokens_per_turn',
      'tool_calls',
      'tool_denial_rate',
      'tool_failure_rate',
      'tool_latency',
      'tool_time_share',
      'tools_never_called',
      'tools_per_turn',
      'trajectory_checks',
      'truncated_answers',
      'ungrounded_entities',
      'unsupported_claims',
    ]);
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
