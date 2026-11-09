export const OBSERVABILITY_TABS = String.raw`
  var TABS = [['overview', 'Vue d’ensemble'], ['latency', 'Latence'], ['tokens', 'Tokens et quota'],
    ['quality', 'Qualité'], ['tools', 'Outils'], ['routing', 'Routage'], ['reliability', 'Fiabilité des modèles'],
    ['security', 'Sécurité et accès'], ['no_model', 'Sans modèle'], ['platform', 'Plateforme et dérive']];
  var ALERT = { warn: true, critical: true };
  var DIM_LABELS = { agent: 'agent', link: 'maillon', surface: 'surface' };

  function chartFor(s) {
    var d = s.definition, r = s.reading;
    if (d.id === 'latency_breakdown') { return chartStacked(r.detail); }
    if (d.id === 'tokens_per_day_vs_quota') { return chartGauge(r.value, d.thresholds); }
    if (r.histogram) { return chartHistogram(r.histogram); }
    if (r.breakdown) { return chartBreakdown(r.breakdown, d.unit); }
    return chartSeries(r.series);
  }

  function card(s) {
    var d = s.definition, r = s.reading;
    var value = r.value === null ? '—' : esc(r.value) + (UNITS[d.unit] || '');
    var detail = r.detail ? Object.keys(r.detail).map(function (k) {
      return esc(k) + ' ' + esc(r.detail[k] === null ? '—' : r.detail[k]);
    }).join(' · ') : '';
    var t = d.thresholds;
    var src = d.source.from ? d.source.from.join(' · ') : d.source.notMeasured;
    var unfiltered = r.unfiltered && r.unfiltered.length
      ? '<div class="unfiltered">non filtré par ' + r.unfiltered.map(function (x) { return esc(DIM_LABELS[x] || x); }).join(', ') + '</div>' : '';
    return '<div class="card ' + esc(r.state) + '">'
      + '<div class="label">' + esc(d.label) + '</div>'
      + '<div class="state-word">' + esc(STATES[r.state] || r.state) + '</div>'
      + '<div class="value">' + value + '</div>'
      + '<div class="n">n = ' + esc(r.n) + ' · fenêtre ' + esc(d.window) + '</div>'
      + unfiltered
      + (detail ? '<div class="detail">' + detail + '</div>' : '')
      + chartFor(s)
      + '<details><summary>Fiche</summary>'
      + '<p><b>Question</b> : ' + esc(d.question) + '</p>'
      + (t ? '<p><b>Seuils</b> : attention ' + esc(t.warn) + (t.critical !== undefined ? ', critique ' + esc(t.critical) : '') + ' — ' + esc(t.justification) + '</p>' : '<p><b>Seuils</b> : aucun, signal de contexte.</p>')
      + '<p><b>Si rouge</b> : ' + esc(d.action) + '</p>'
      + '<p><b>Propriétaire</b> : ' + esc(d.owner) + ' · <b>Source</b> : ' + esc(src) + '</p>'
      + '</details></div>';
  }

  function isAlert(s) {
    return ALERT[s.reading.state] === true && s.definition.thresholds !== null;
  }

  function tabBadges(data) {
    var counts = {};
    data.signals.forEach(function (s) {
      if (isAlert(s)) { counts[s.definition.tab] = (counts[s.definition.tab] || 0) + 1; }
    });
    return counts;
  }

  function renderTab(data, tab) {
    var mine = data.signals.filter(function (s) { return s.definition.tab === tab; });
    if (tab !== 'overview') {
      return '<div class="grid">' + mine.map(card).join('') + '</div>';
    }
    var alerts = data.signals.filter(function (s) { return s.definition.tab !== 'overview' && isAlert(s); });
    var known = data.signals.filter(function (s) { return s.definition.thresholds === null && ALERT[s.reading.state] === true; });
    var note = known.length ? '<p class="calm">' + esc(known.length) + (known.length > 1 ? ' risques connus : ' : ' risque connu : ') + known.map(function (s) { return esc(s.definition.label); }).join(', ') + '</p>' : '';
    var calm = '<p class="calm">Rien à signaler sur ' + esc(data.traced) + ' exécutions.</p>';
    return '<div class="grid slo">' + mine.map(card).join('') + '</div>'
      + '<h2>En alerte</h2>'
      + (alerts.length ? '<div class="grid">' + alerts.map(card).join('') + '</div>' : calm)
      + note;
  }
`;
