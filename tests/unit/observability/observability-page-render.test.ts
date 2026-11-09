import { describe, it, expect } from 'vitest';
import vm from 'node:vm';

import { OBSERVABILITY_CHARTS } from '../../../src/api/observability-charts.script';
import { OBSERVABILITY_TABS } from '../../../src/api/observability-tabs.script';
import { buildObservabilitySnapshot } from '../../../src/features/observability/domain/services/observability-snapshot';
import { emptyFacts, NOW, runFact } from '../../helpers/observability-facts';

const PRELUDE = `
  var STATES = { ok: 'ok', warn: 'attention', critical: 'critique', insufficient_sample: 'échantillon insuffisant', no_data_yet: 'rien encore', not_measured: 'non mesuré' };
  var UNITS = { ms: ' ms', percent: ' %', count: '', per_day: ' / jour', hours: ' h', ratio: '', text: '', usd: ' $' };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
`;

function render(data: unknown, tab: string): string {
  const sandbox: Record<string, unknown> = { data, tab, out: '' };
  vm.runInNewContext(
    `${PRELUDE}${OBSERVABILITY_CHARTS}${OBSERVABILITY_TABS}; out = renderTab(data, tab);`,
    sandbox,
  );
  return String(sandbox.out);
}

const snapshot = (runs = [runFact()]) =>
  JSON.parse(
    JSON.stringify(
      buildObservabilitySnapshot(emptyFacts({ runs }), { now: NOW, deploymentCommit: 'abc1234' }),
    ),
  );

describe('rendu des onglets', () => {
  it('chaque onglet se rend sans lever', () => {
    for (const tab of [
      'overview',
      'latency',
      'tokens',
      'quality',
      'tools',
      'routing',
      'reliability',
      'security',
      'no_model',
      'platform',
    ]) {
      expect(() => render(snapshot(), tab), tab).not.toThrow();
    }
  });

  it('vue d’ensemble sans alerte : « Rien à signaler sur N exécutions »', () => {
    const data = snapshot();
    expect(render(data, 'overview')).toContain('Effets qui peuvent se répéter');
    for (const s of data.signals) {
      if (s.reading.state === 'warn' || s.reading.state === 'critical') s.reading.state = 'ok';
    }
    expect(render(data, 'overview')).toContain('Rien à signaler sur');
  });

  it('un libellé hostile est échappé', () => {
    const data = snapshot();
    data.signals[0].definition.label = '<img src=x onerror=alert(1)>';
    const html = render(data, data.signals[0].definition.tab);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });

  it('l’état est écrit en toutes lettres', () => {
    expect(render(snapshot(), 'latency')).toMatch(
      /échantillon insuffisant|rien encore|non mesuré|ok/,
    );
  });
});
