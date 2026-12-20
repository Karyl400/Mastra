import { UI_COMMON_SCRIPT } from '../dashboard-ui/ui-common.script';
import { UI_SESSION_SCRIPT } from '../dashboard-ui/ui-session.script';
import { UI_POLL_SCRIPT } from '../dashboard-ui/ui-poll.script';
import { UI_LOGIN_SCRIPT } from '../dashboard-ui/ui-login.script';
import { RECRUITMENT_HELP } from './recruitment-help';
import { RECRUITMENT_STATE_SCRIPT } from './recruitment-state.script';

export const RECRUITMENT_SCRIPT = String.raw`(function () {
${UI_COMMON_SCRIPT}${RECRUITMENT_STATE_SCRIPT}${UI_POLL_SCRIPT}${UI_LOGIN_SCRIPT}${UI_SESSION_SCRIPT}
  Object.assign(HELP, ${JSON.stringify(RECRUITMENT_HELP)});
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

  function total(days) { return days.reduce(function (s, d) { return s + d.count; }, 0); }

  function bars(days) {
    var max = Math.max.apply(null, days.map(function (d) { return d.count; }).concat([1]));
    var today = days.length ? days[0].day : '';
    var cols = days.map(function (d, i) {
      var h = d.count ? (d.count / max) * 100 : 0;
      return '<div class="col' + (d.count ? '' : ' zero') + (d.day === today ? ' today' : '') + '" title="'
        + esc(d.day) + ' : ' + esc(d.count) + ' entretien(s)"><span class="n">' + esc(d.count) + '</span>'
        + '<div class="bar" style="height:' + h + '%"></div></div>';
    }).join('');
    var axis = days.map(function (d) {
      var dt = new Date(d.day + 'T00:00:00Z');
      return '<div class="d' + (d.day === today ? ' today' : '') + '">'
        + (d.day === today ? 'auj.' : DAYS[dt.getUTCDay()]) + '<br>' + d.day.slice(8) + '</div>';
    }).join('');
    var busy = days.filter(function (d) { return d.count; }).map(function (d) { return d.day + ' : ' + d.count; });
    var label = total(days) + ' entretiens sur les ' + days.length + ' prochains jours'
      + (busy.length ? '. ' + busy.join(', ') : '.');
    return '<div class="chart-box" role="img" aria-label="' + esc(label) + '"><div class="chart">' + cols + '</div><div class="axis">' + axis + '</div></div>';
  }

  function group(g, byKey) {
    var cards = g[3].map(function (k) { return byKey[k]; }).filter(Boolean);
    if (!cards.length) return '';
    return '<h2>' + g[0] + '</h2><p class="section-note">' + g[1] + '</p><div class="grid'
      + (g[2] ? ' hero' : '') + '">' + cards.map(card).join('') + '</div>';
  }

  function render(data) {
    setRail(data.at);
    var byKey = {};
    data.metrics.forEach(function (m) { byKey[m.key] = m; });
    var missing = data.metrics.filter(function (m) { return !m.reading.available && !m.source.derived; });
    var n = total(data.upcomingPerDay);
    var html = brief(data.metrics) + (data.unreadableTables.length
      ? '<p class="note"><b>Certaines données sont momentanément illisibles</b> (' + esc(data.unreadableTables.join(', ')) + '). Les chiffres concernés peuvent manquer ; réessaie dans quelques minutes.</p>' : '');
    html += group(GROUPS[0], byKey)
      + '<h2>' + n + ' entretien' + (n > 1 ? 's' : '') + ' dans les 14 prochains jours</h2>'
      + '<p class="section-note">Chaque barre est un jour, le chiffre au-dessus est le nombre d’entretiens confirmés. Aujourd’hui est en couleur pleine. Les jours sont en heure universelle (UTC).</p>'
      + bars(data.upcomingPerDay) + group(GROUPS[1], byKey) + group(GROUPS[2], byKey);
    if (missing.length) {
      html += '<details class="absent" open><summary><h2>Ce que cette page ne sait pas encore mesurer (' + missing.length
        + ')</h2></summary><div class="grid">' + missing.map(card).join('') + '</div></details>';
    }
    swap(html);
  }

  initCommon(function () { pollData('/dashboard/recruitment/metrics', render); }, 30000);
})();
`;
