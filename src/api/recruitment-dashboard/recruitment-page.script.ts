import { UI_COMMON_SCRIPT } from '../dashboard-ui/ui-common.script';
import { UI_SESSION_SCRIPT } from '../dashboard-ui/ui-session.script';

export const RECRUITMENT_SCRIPT = String.raw`(function () {
${UI_COMMON_SCRIPT}${UI_SESSION_SCRIPT}
  var timer = null;
  var DAYS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  var GROUPS = [
    ['En ce moment', 'Ce qui demande de l’attention aujourd’hui.', true,
      ['recruitment.upcoming', 'recruitment.next7Days', 'recruitment.pending']],
    ['Activité des 30 derniers jours', 'Ce qui a été envoyé et réservé.', false,
      ['recruitment.sent', 'recruitment.requesters', 'recruitment.slots', 'recruitment.positions']],
    ['Qualité du suivi', 'Rappels, agenda et avis : le suivi tient-il ses promesses ?', false,
      ['recruitment.reminderRate', 'recruitment.reminderDone', 'recruitment.calendarRate',
       'recruitment.feedbackRate', 'recruitment.feedbackDeclined']]
  ];

  function bars(days) {
    var max = Math.max.apply(null, days.map(function (d) { return d.count; }).concat([1]));
    var today = days.length ? days[0].day : '';
    var cols = days.map(function (d, i) {
      var h = d.count ? Math.max(8, Math.round((d.count / max) * 100)) : 0;
      return '<div class="col' + (d.count ? '' : ' zero') + (d.day === today ? ' today' : '') + '" title="'
        + esc(d.day) + ' : ' + esc(d.count) + ' entretien(s)"><span class="n">' + esc(d.count) + '</span>'
        + '<div class="bar" style="height:' + h + '%"></div></div>';
    }).join('');
    var axis = days.map(function (d) {
      var dt = new Date(d.day + 'T00:00:00Z');
      return '<div class="d' + (d.day === today ? ' today' : '') + '">' + DAYS[dt.getUTCDay()]
        + '<br>' + d.day.slice(8) + '</div>';
    }).join('');
    var total = days.reduce(function (s, d) { return s + d.count; }, 0);
    return '<div class="chart-box" role="img" aria-label="' + total + ' entretiens sur les ' + days.length
      + ' prochains jours"><div class="chart">' + cols + '</div><div class="axis">' + axis + '</div></div>';
  }

  function group(g, byKey) {
    var cards = g[3].map(function (k) { return byKey[k]; }).filter(Boolean);
    if (!cards.length) return '';
    return '<h2>' + g[0] + '</h2><p class="section-note">' + g[1] + '</p><div class="grid'
      + (g[2] ? ' hero' : '') + '">' + cards.map(card).join('') + '</div>';
  }

  function render(data) {
    $('rail').textContent = 'INSTANTANÉ ' + data.at.slice(0, 19).replace('T', ' ') + ' UTC';
    var byKey = {};
    data.metrics.forEach(function (m) { byKey[m.key] = m; });
    var missing = data.metrics.filter(function (m) { return !m.reading.available && !m.source.derived; });
    var html = data.unreadableTables.length
      ? '<p class="note"><b>Tables illisibles :</b> ' + esc(data.unreadableTables.join(', ')) + '.</p>' : '';
    html += group(GROUPS[0], byKey)
      + '<h2>Agenda des 14 prochains jours</h2><p class="section-note">Entretiens déjà confirmés, jours en UTC. Aujourd’hui est en couleur pleine.</p>'
      + bars(data.upcomingPerDay) + group(GROUPS[1], byKey) + group(GROUPS[2], byKey);
    if (missing.length) {
      html += '<details class="absent" open><summary>Ce que ce produit ne mesure pas encore (' + missing.length
        + ')</summary><div class="grid">' + missing.map(card).join('') + '</div></details>';
    }
    $('main').innerHTML = html;
  }

  function refused(status, reason) {
    var closed = status === 503 && reason === 'dashboard_token_not_configured';
    setAuthed(false);
    setState('bad', closed ? 'Route fermée' : 'Jeton refusé');
    failure(closed ? 'Le serveur n’a pas de jeton configuré.' : 'Ce jeton n’est pas accepté. Vérifie-le puis réessaie.');
  }

  function poll() {
    var token = sessionStorage.getItem('marcel.dashboard');
    if (!token) { setState('idle', 'Jeton requis'); return; }
    loading();
    fetch('/dashboard/recruitment/metrics', { headers: { authorization: 'Bearer ' + token } })
      .then(function (res) { return res.json().then(function (b) { return { s: res.status, b: b }; }); })
      .then(function (out) {
        if (out.s === 401) return refused(out.s, out.b.reason);
        if (!out.b.ok) { setAuthed(true); setState('bad', 'Lecture impossible'); return failure('La lecture a échoué côté serveur. Réessaie dans un instant.'); }
        setAuthed(true); setState('live', 'En direct'); render(out.b); stamp();
      })
      .catch(function () { setState('bad', 'Injoignable'); failure('Le serveur ne répond pas. Vérifie ta connexion.'); });
  }

  function start() { if (timer) clearInterval(timer); poll(); timer = setInterval(poll, 30000); }

  initCommon(start);
  if (sessionStorage.getItem('marcel.dashboard')) start();
})();
`;
