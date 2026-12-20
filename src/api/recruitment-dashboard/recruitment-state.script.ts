export const RECRUITMENT_STATE_SCRIPT = String.raw`
  var RATES = ['recruitment.slots', 'recruitment.reminderRate', 'recruitment.reminderDone',
    'recruitment.calendarRate', 'recruitment.feedbackRate'];

  STATE = function (m) {
    var r = m.reading;
    if (!r.available) return null;
    if (m.key === 'recruitment.pending') {
      return r.value > 0 ? { cls: 'attn', text: 'À valider' } : { cls: 'ok', text: 'Rien en attente' };
    }
    if (RATES.indexOf(m.key) < 0) return null;
    if (r.value >= 70) return { cls: 'ok', text: 'Bien' };
    return r.value >= 40 ? { cls: 'mid', text: 'Moyen' } : { cls: 'attn', text: 'Faible' };
  };

  function brief(metrics) {
    var shown = metrics.filter(function (m) { return STATE(m) && STATE(m).cls === 'attn'; });
    var up = metrics.filter(function (x) { return x.key === 'recruitment.next7Days' && x.reading.available; })[0];
    var week = up ? up.reading.value + ' entretien' + (up.reading.value > 1 ? 's' : '') + ' cette semaine. ' : '';
    if (!shown.length) {
      return '<section class="brief ok" role="status"><span class="ico" aria-hidden="true">✓</span><div><h2>Tout est en ordre</h2><p>'
        + week + 'Aucun point ne demande ton attention.</p></div></section>';
    }
    var names = shown.map(function (m) { return m.label; }).join(' · ');
    return '<section class="brief attn" role="status"><span class="ico" aria-hidden="true">!</span><div><h2>'
      + shown.length + ' point' + (shown.length > 1 ? 's' : '') + ' à regarder</h2><p>' + week + esc(names)
      + '. Les cartes concernées ont un bandeau orange.</p></div></section>';
  }
`;
