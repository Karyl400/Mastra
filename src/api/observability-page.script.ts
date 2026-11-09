import { OBSERVABILITY_CHARTS } from './observability-charts.script';
import { OBSERVABILITY_TABS } from './observability-tabs.script';

export const OBSERVABILITY_SCRIPT = String.raw`(function () {
  var STATES = { ok: 'ok', warn: 'attention', critical: 'critique', insufficient_sample: 'échantillon insuffisant', no_data_yet: 'rien encore', not_measured: 'non mesuré' };
  var UNITS = { ms: ' ms', percent: ' %', count: '', per_day: ' / jour', hours: ' h', ratio: '', text: '', usd: ' $' };
  var LINK_LABELS = { google: 'gemini' };
  var KEY = 'marcel-observability-token';
  var $ = function (id) { return document.getElementById(id); };
  var last = null;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
${OBSERVABILITY_CHARTS}
${OBSERVABILITY_TABS}
  function readHash() {
    var raw = location.hash.replace(/^#/, '');
    var parts = raw.split('?');
    var tab = TABS.some(function (t) { return t[0] === parts[0]; }) ? parts[0] : 'overview';
    var filters = { window: '7d', agent: 'all', link: 'all', surface: 'all' };
    try {
      (parts[1] || '').split('&').forEach(function (pair) {
        var kv = pair.split('=');
        if (Object.prototype.hasOwnProperty.call(filters, kv[0]) && kv[1]) { filters[kv[0]] = decodeURIComponent(kv[1]); }
      });
    } catch (e) {
      filters = { window: '7d', agent: 'all', link: 'all', surface: 'all' };
    }
    return { tab: tab, filters: filters };
  }

  function writeHash(tab, filters) {
    var q = Object.keys(filters).filter(function (k) { return filters[k] !== 'all' && !(k === 'window' && filters[k] === '7d'); })
      .map(function (k) { return k + '=' + encodeURIComponent(filters[k]); }).join('&');
    location.hash = tab + (q ? '?' + q : '');
  }

  function fillSelect(id, values, current, label) {
    var sel = $(id);
    var opts = ['all'].concat(values);
    if (opts.indexOf(current) === -1) { opts.push(current); }
    sel.innerHTML = opts.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v === 'all' ? 'tous' : (label[v] || v)) + '</option>';
    }).join('');
  }

  function render(data) {
    var h = readHash();
    var badges = tabBadges(data);
    $('tabs').innerHTML = TABS.map(function (t) {
      var n = badges[t[0]] || 0;
      return '<a href="#" data-tab="' + esc(t[0]) + '" class="' + (t[0] === h.tab ? 'on' : '') + '">' + esc(t[1])
        + (n ? ' <span class="badge" aria-label="' + esc(n) + ' en alerte">' + esc(n) + '</span>' : '') + '</a>';
    }).join('');
    fillSelect('f-agent', data.available.agents, h.filters.agent, {});
    fillSelect('f-link', data.available.links.map(function (l) { return LINK_LABELS[l] || l; }), h.filters.link, {});
    $('f-window').value = h.filters.window;
    $('f-surface').value = h.filters.surface;
    $('main').innerHTML = renderTab(data, h.tab);
    $('foot').textContent = data.traced + ' exécutions lues sur 14 jours'
      + (data.facts.truncated ? ' (tronqué : seules les plus récentes)' : '')
      + (data.facts.notMeasured ? ', dont ' + data.facts.notMeasured + ' antérieures à l’étape 2' : '')
      + (data.unreadableDetails ? ', ' + data.unreadableDetails + ' traces illisibles' : '')
      + (data.unreadableTables.length ? ' · tables illisibles : ' + data.unreadableTables.join(', ') : '')
      + '. Une trace peut manquer : l’audit ne bloque jamais une réponse.';
    $('state').textContent = 'à jour ' + new Date(data.at).toLocaleTimeString('fr-FR');
    $('stale').textContent = '';
  }

  function stale(reason) {
    $('state').textContent = reason;
    if (last) { $('stale').textContent = 'Données du ' + new Date(last.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' — la lecture a échoué.'; }
  }

  function load() {
    var token = '';
    try { token = sessionStorage.getItem(KEY) || ''; } catch (e) {}
    if (!token) { $('state').textContent = 'jeton requis'; $('stale').textContent = ''; return; }
    var f = readHash().filters;
    var q = Object.keys(f).map(function (k) { return k + '=' + encodeURIComponent(f[k]); }).join('&');
    fetch('/observability/signals?' + q, { headers: { 'Authorization': 'Bearer ' + token } })
      .then(function (res) { return res.json().then(function (body) { return { status: res.status, body: body }; }); })
      .then(function (x) {
        if (!x.body.ok) { stale('refusé (' + x.status + (x.body.filter ? ', filtre ' + x.body.filter : '') + ')'); return; }
        last = x.body;
        render(last);
      })
      .catch(function () { stale('lecture impossible'); });
  }

  $('tabs').addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-tab]') : null;
    if (!a) { return; }
    e.preventDefault();
    writeHash(a.getAttribute('data-tab'), readHash().filters);
  });
  ['f-window', 'f-agent', 'f-link', 'f-surface'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      var h = readHash();
      h.filters[id.slice(2)] = $(id).value;
      writeHash(h.tab, h.filters);
    });
  });
  window.addEventListener('hashchange', function () {
    var f = readHash().filters;
    $('f-window').value = f.window;
    $('f-surface').value = f.surface;
    if (last && last.filters && JSON.stringify(last.filters) === JSON.stringify(f)) { render(last); } else { load(); }
  });
  $('go').addEventListener('click', function () {
    try { sessionStorage.setItem(KEY, $('token').value.trim()); } catch (e) {}
    load();
  });
  load();
  setInterval(load, 60000);
})();
`;
