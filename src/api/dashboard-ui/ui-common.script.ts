export const UI_COMMON_SCRIPT = String.raw`
  var GAPS = {
    no_mechanism: ['Non mesuré', 'Le produit n’a pas cette fonction'],
    not_persisted: ['Non mesuré', 'Mesuré à l’exécution, écrit nulle part'],
    no_events: ['Non mesuré', 'L’abonnement Slack manque'],
    external_owner: ['Non mesuré', 'La mesure appartient à la plateforme'],
    read_failed: ['Illisible', 'Table illisible sur cette base'],
    no_data_yet: ['Pas encore', 'Rien encore : le produit sait mesurer ceci'],
    not_comparable: ['Pas comparable', 'Compteurs de durées de vie différentes']
  };
  var UNITS = { percent: ' %', minutes: ' min', ms: ' ms', count: '' };
  var $ = function (id) { return document.getElementById(id); };
  var lastAt = 0;
  var HELP = {};
  var STATE = function () { return null; };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function source(m) {
    var text = m.source.from.join(' · ') + (m.source.caveat ? ' — ' + m.source.caveat : '');
    return '<details class="src"><summary>Source</summary><p>' + esc(text) + '</p></details>';
  }

  function gapCard(m) {
    var r = m.reading, s = m.source, g = GAPS[r.gap] || ['Non mesuré', r.gap];
    var soft = r.gap === 'no_data_yet' || r.gap === 'not_comparable';
    return '<article class="card gap"><h3 class="label">' + esc(m.label) + '</h3>'
      + '<span class="badge' + (soft ? ' soft' : '') + '">' + g[0] + '</span>'
      + '<p class="none">' + g[1] + '</p>'
      + (s.derived ? '' : '<details class="src"><summary>Pourquoi, et ce qu’il faudrait</summary><p class="because">'
        + esc(s.because) + '</p><p class="because"><b>Ce qu’il faudrait :</b> ' + esc(s.wouldTake) + '</p></details>')
      + '</article>';
  }

  function helpLines(m, st) {
    var h = HELP[m.key];
    if (!h) return '';
    var chip = st ? '<span class="chip ' + st.cls + '">' + esc(st.text) + '</span>' : '';
    return '<p class="help">' + esc(h[0]) + '</p>' + chip
      + (h[1] && (!st || st.cls !== 'ok') ? '<p class="help todo"><b>À faire :</b> ' + esc(h[1]) + '</p>' : '');
  }

  function card(m) {
    var r = m.reading;
    if (!r.available) return gapCard(m);
    var warn = r.detail && r.detail.indexOf('incohérent') >= 0;
    var st = STATE(m);
    return '<article class="card' + (st ? ' ' + st.cls : '') + '"><h3 class="label">' + esc(m.label) + '</h3>'
      + '<p class="value">' + esc(r.value) + '<span class="unit">' + (UNITS[m.unit] || '') + '</span></p>'
      + (m.unit === 'percent' ? '<meter min="0" max="100" value="' + esc(r.value) + '" aria-hidden="true"></meter>' : '')
      + (r.detail ? '<p class="detail' + (warn ? ' warn' : '') + '">' + esc(r.detail) + '</p>' : '')
      + helpLines(m, st) + source(m) + '</article>';
  }
`;
