export const OBSERVABILITY_SCRIPT = String.raw`(function () {
  var LAYERS = [['service', 'Service'], ['freshness', 'Fraîcheur'], ['health', 'Santé'], ['idempotence', 'Idempotence et reprises']];
  var STATES = { ok: 'ok', warn: 'attention', critical: 'critique', insufficient_sample: 'échantillon insuffisant', no_data_yet: 'rien encore', not_measured: 'non mesuré' };
  var UNITS = { ms: ' ms', percent: ' %', count: '', per_day: ' / jour', hours: ' h', ratio: ' KO', text: '' };
  var KEY = 'marcel-observability-token';
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function spark(series) {
    if (!series) { return ''; }
    var vals = series.map(function (p) { return p.value; });
    var max = Math.max.apply(null, vals.filter(function (v) { return v !== null; }).concat([1]));
    var pts = series.map(function (p, i) {
      return p.value === null ? null : (i * 100 / (series.length - 1)) + ',' + (28 - p.value / max * 26);
    }).filter(Boolean).join(' ');
    return '<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none"><polyline points="' + pts + '"/></svg>';
  }

  function hist(h) {
    if (!h) { return ''; }
    var max = Math.max.apply(null, h.map(function (b) { return b.count; }).concat([1]));
    return '<div class="hist" title="≤2 s, ≤5 s, ≤10 s, ≤15 s, ≤25 s, au-delà">' + h.map(function (b) {
      return '<span style="height:' + (b.count / max * 100) + '%"></span>';
    }).join('') + '</div>';
  }

  function card(s) {
    var d = s.definition, r = s.reading;
    var value = r.value === null ? '—' : esc(r.value) + (UNITS[d.unit] || '');
    var detail = r.detail ? Object.keys(r.detail).map(function (k) { return esc(k) + ' ' + esc(r.detail[k] === null ? '—' : r.detail[k]); }).join(' · ') : '';
    var t = d.thresholds;
    var src = d.source.from ? d.source.from.join(' · ') : d.source.notMeasured;
    return '<div class="card ' + r.state + '">'
      + '<div class="label">' + esc(d.label) + ' — ' + esc(STATES[r.state]) + '</div>'
      + '<div class="value">' + value + '</div>'
      + '<div class="n">n = ' + r.n + ' · fenêtre ' + esc(d.window) + '</div>'
      + (detail ? '<div class="detail">' + detail + '</div>' : '')
      + hist(r.histogram) + spark(r.series)
      + '<details><summary>Fiche</summary>'
      + '<p><b>Question</b> : ' + esc(d.question) + '</p>'
      + (t ? '<p><b>Seuils</b> : attention ' + esc(t.warn) + (t.critical !== undefined ? ', critique ' + esc(t.critical) : '') + ' — ' + esc(t.justification) + '</p>' : '')
      + '<p><b>Si rouge</b> : ' + esc(d.action) + '</p>'
      + '<p><b>Propriétaire</b> : ' + esc(d.owner) + ' · <b>Source</b> : ' + esc(src) + '</p>'
      + '</details></div>';
  }

  function render(data) {
    var counts = {};
    data.signals.forEach(function (s) { counts[s.reading.state] = (counts[s.reading.state] || 0) + 1; });
    $('band').innerHTML = Object.keys(STATES).filter(function (k) { return counts[k]; }).map(function (k) {
      return '<span>' + esc(STATES[k]) + ' : ' + counts[k] + '</span>';
    }).join('');
    $('main').innerHTML = LAYERS.map(function (l) {
      var cards = data.signals.filter(function (s) { return s.definition.layer === l[0]; }).map(card).join('');
      return '<h2>' + esc(l[1]) + '</h2><div class="grid">' + cards + '</div>';
    }).join('');
    $('foot').textContent = data.traced + ' exécutions tracées sur 14 jours'
      + (data.unreadableDetails ? ', ' + data.unreadableDetails + ' traces illisibles' : '')
      + (data.unreadableTables.length ? ' · tables illisibles : ' + data.unreadableTables.join(', ') : '')
      + '. Une trace peut manquer : l’audit ne bloque jamais une réponse.';
    $('state').textContent = 'à jour ' + new Date(data.at).toLocaleTimeString('fr-FR');
  }

  function load() {
    var token = '';
    try { token = sessionStorage.getItem(KEY) || ''; } catch (e) {}
    if (!token) { $('state').textContent = 'jeton requis'; return; }
    fetch('/observability/signals', { headers: { 'Authorization': 'Bearer ' + token } })
      .then(function (res) { return res.json().then(function (body) { return { status: res.status, body: body }; }); })
      .then(function (x) {
        if (!x.body.ok) { $('state').textContent = 'refusé (' + x.status + ')'; return; }
        render(x.body);
      })
      .catch(function () { $('state').textContent = 'lecture impossible'; });
  }

  $('go').addEventListener('click', function () {
    try { sessionStorage.setItem(KEY, $('token').value.trim()); } catch (e) {}
    load();
  });
  load();
  setInterval(load, 60000);
})();
`;
