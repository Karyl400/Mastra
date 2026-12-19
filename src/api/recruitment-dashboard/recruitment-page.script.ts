export const RECRUITMENT_SCRIPT = String.raw`(function () {
  var GAPS = {
    no_mechanism: 'Le produit n’a pas cette fonction',
    not_persisted: 'Mesuré à l’exécution, écrit nulle part',
    read_failed: 'Table illisible sur cette base',
    no_data_yet: 'Rien encore — le produit sait mesurer ceci'
  };
  var UNITS = { percent: ' %', minutes: ' min', ms: ' ms', count: '' };
  var $ = function (id) { return document.getElementById(id); };
  var timer = null;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function card(m) {
    var r = m.reading, s = m.source;
    if (r.available) {
      return '<div class="card"><div class="label">' + esc(m.label) + '</div>'
        + '<div class="value">' + esc(r.value) + (UNITS[m.unit] || '') + '</div>'
        + (r.detail ? '<div class="detail">' + esc(r.detail) + '</div>' : '')
        + '<div class="src">' + esc(s.from.join(' · ') + (s.caveat ? ' — ' + s.caveat : '')) + '</div></div>';
    }
    return '<div class="card gap"><div class="label">' + esc(m.label) + '</div>'
      + '<div class="value none">' + esc(GAPS[r.gap] || r.gap) + '</div>'
      + (s.derived ? '' : '<div class="because">' + esc(s.because)
        + '<br /><br /><b>Ce qu’il faudrait :</b> ' + esc(s.wouldTake) + '</div>') + '</div>';
  }

  function bars(days) {
    var max = Math.max.apply(null, days.map(function (d) { return d.count; }).concat([1]));
    return '<div class="chart">' + days.map(function (d) {
      var h = Math.round((d.count / max) * 100);
      return '<div class="col"><div class="n">' + esc(d.count) + '</div>'
        + '<div class="bar" style="height:' + h + 'px"></div>'
        + '<div class="d">' + esc(d.day.slice(5)) + '</div></div>';
    }).join('') + '</div>';
  }

  function render(data) {
    $('rail').textContent = 'INSTANTANÉ ' + data.at.slice(0, 19).replace('T', ' ') + ' UTC';
    var html = '';
    if (data.unreadableTables.length) {
      html += '<p class="note"><b>Tables illisibles :</b> ' + esc(data.unreadableTables.join(', ')) + '.</p>';
    }
    var done = data.metrics.filter(function (m) { return m.reading.available || m.source.derived; });
    var missing = data.metrics.filter(function (m) { return !m.reading.available && !m.source.derived; });
    html += '<h2>Entretiens</h2><div class="grid">' + done.map(card).join('') + '</div>';
    html += '<h2>Agenda des 14 prochains jours</h2>' + bars(data.upcomingPerDay);
    html += '<h2>Ce que ce produit ne mesure pas encore</h2><div class="grid">' + missing.map(card).join('') + '</div>';
    $('main').innerHTML = html;
  }

  function poll() {
    var token = sessionStorage.getItem('marcel.dashboard');
    if (!token) { $('state').textContent = 'jeton requis'; return; }
    fetch('/dashboard/recruitment/metrics', { headers: { authorization: 'Bearer ' + token } })
      .then(function (res) { return res.json(); })
      .then(function (body) {
        $('state').className = body.ok ? 'state live' : 'state bad';
        $('state').textContent = body.ok ? 'en direct' : 'refusé : ' + body.reason;
        if (body.ok) render(body);
      })
      .catch(function (e) { $('state').className = 'state bad'; $('state').textContent = 'injoignable : ' + e.message; });
  }

  function start() { if (timer) clearInterval(timer); poll(); timer = setInterval(poll, 30000); }

  $('go').onclick = function () {
    var v = $('token').value.trim();
    if (v) sessionStorage.setItem('marcel.dashboard', v);
    $('token').value = '';
    start();
  };
  $('token').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('go').click(); });
  if (sessionStorage.getItem('marcel.dashboard')) start();
})();
`;
