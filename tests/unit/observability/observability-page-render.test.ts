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
    for (const s of data.signals) {
      if (
        s.definition.thresholds !== null &&
        (s.reading.state === 'warn' || s.reading.state === 'critical')
      )
        s.reading.state = 'ok';
    }
    const html = render(data, 'overview');
    expect(html).toContain('Rien à signaler sur');
    expect(html).toContain('risque connu');
    expect(html).toContain('Effets qui peuvent se répéter');
  });

  it('un signal de contexte n’alimente pas les pastilles', () => {
    const sandbox: Record<string, unknown> = { data: snapshot(), out: '' };
    vm.runInNewContext(
      `${PRELUDE}${OBSERVABILITY_CHARTS}${OBSERVABILITY_TABS}; out = JSON.stringify(tabBadges(data));`,
      sandbox,
    );
    expect(JSON.parse(String(sandbox.out)).security).toBeUndefined();
  });

  it('clés et détails hostiles sont échappés, graphiques et fiches présents', () => {
    const data = snapshot();
    const s = data.signals[0];
    s.reading.breakdown = { '<img src=x onerror=1>': 3, b: 1 };
    s.reading.detail = { k: '<img src=x onerror=1>' };
    s.reading.series = [
      { day: '2026-11-01', value: 1 },
      { day: '2026-11-02', value: 2 },
    ];
    const html = render(data, s.definition.tab);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
    expect(html).toContain('<svg');
    expect(html).toContain('<details>');
    expect(html).toContain('class="bars"');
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

import { OBSERVABILITY_SCRIPT } from '../../../src/api/observability-page.script';

function runPage(hash: string, token: string, body?: unknown) {
  const els: Record<string, Record<string, unknown>> = {};
  const get = (id: string) =>
    (els[id] ??= {
      id,
      value: '',
      textContent: '',
      innerHTML: '',
      addEventListener: () => undefined,
    });
  const sandbox = {
    document: { getElementById: get },
    location: { hash },
    window: { addEventListener: () => undefined },
    sessionStorage: { getItem: () => token, setItem: () => undefined },
    fetch: () =>
      body
        ? Promise.resolve({ status: 200, json: () => Promise.resolve(body) })
        : new Promise(() => undefined),
    setInterval: () => 0,
    JSON,
    Object,
    encodeURIComponent,
    decodeURIComponent,
    Date,
  };
  vm.runInNewContext(OBSERVABILITY_SCRIPT, sandbox);
  return { els, get };
}

describe('script de page', () => {
  it('un fragment mal formé ne fait pas lever la page', () => {
    expect(() => runPage('#tokens?agent=%E0%A4%A', 'x')).not.toThrow();
  });

  it('une clé de prototype n’entre pas dans les filtres', () => {
    expect(() => runPage('#latency?toString=1', 'x')).not.toThrow();
  });

  it('jeton absent : la bannière périmée est vidée', () => {
    const { els } = runPage('#latency', '');
    expect(els['state'].textContent).toBe('jeton requis');
    expect(els['stale'].textContent).toBe('');
  });

  it('les quatre filtres reflètent le fragment au premier rendu', async () => {
    const { els } = runPage('#latency?window=24h&surface=dm', 'x', { ...snapshot(), ok: true });
    await new Promise((r) => setTimeout(r, 10));
    expect(els['f-window'].value).toBe('24h');
    expect(els['f-surface'].value).toBe('dm');
  });
});
