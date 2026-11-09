export const OBSERVABILITY_CHARTS = String.raw`
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

  function chartSeries(series) {
    if (!series || series.length < 2) { return ''; }
    var vals = series.map(function (p) { return num(p.value); });
    var max = Math.max.apply(null, vals.filter(function (v) { return v !== null; }).concat([1]));
    var pts = vals.map(function (v, i) {
      return v === null ? null : (i * 100 / (series.length - 1)).toFixed(1) + ',' + (30 - v / max * 27).toFixed(1);
    }).filter(Boolean).join(' ');
    return '<svg class="chart series" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label="Série sur 14 jours">'
      + '<polyline points="' + pts + '"/></svg>'
      + '<div class="axis"><span>' + esc(series[0].day.slice(5)) + '</span><span>' + esc(series[series.length - 1].day.slice(5)) + '</span></div>';
  }

  function chartHistogram(h) {
    if (!h) { return ''; }
    var labels = ['≤2 s', '≤5 s', '≤10 s', '≤15 s', '≤25 s', '>25 s'];
    var max = Math.max.apply(null, h.map(function (b) { return b.count; }).concat([1]));
    return '<div class="hist" role="img" aria-label="Histogramme des durées">' + h.map(function (b, i) {
      return '<span title="' + esc(labels[i] || '') + ' : ' + esc(b.count) + '" style="height:' + (b.count / max * 100).toFixed(0) + '%"></span>';
    }).join('') + '</div>';
  }

  function chartBreakdown(b, unit) {
    if (!b) { return ''; }
    var keys = Object.keys(b);
    if (keys.length === 0) { return ''; }
    var nums = keys.map(function (k) { return num(b[k]); });
    var max = Math.max.apply(null, nums.filter(function (v) { return v !== null; }).concat([1]));
    keys.sort(function (x, y) { return (num(b[y]) || 0) - (num(b[x]) || 0); });
    return '<div class="bars">' + keys.map(function (k) {
      var v = num(b[k]);
      var width = v === null ? 0 : (v / max * 100).toFixed(0);
      var shown = b[k] === null ? '—' : esc(b[k]) + (v === null ? '' : (UNITS[unit] || ''));
      return '<div class="bar"><span class="k">' + esc(k) + '</span><span class="track"><i style="width:' + width + '%"></i></span><span class="v">' + shown + '</span></div>';
    }).join('') + '</div>';
  }

  function chartGauge(value, t) {
    var v = num(value);
    if (v === null) { return ''; }
    var w = Math.min(100, Math.max(0, v));
    var marks = t ? [t.warn, t.critical].filter(function (m) { return typeof m === 'number'; }) : [];
    return '<svg class="chart gauge" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="Jauge ' + esc(v) + ' %">'
      + '<rect class="track" x="0" y="2" width="100" height="6"/><rect class="fill" x="0" y="2" width="' + w + '" height="6"/>'
      + marks.map(function (m) { return '<line x1="' + m + '" x2="' + m + '" y1="0" y2="10"/>'; }).join('') + '</svg>';
  }

  function chartStacked(detail) {
    if (!detail) { return ''; }
    var parts = [['queueMs', 'attente'], ['modelMs', 'modèle'], ['postMs', 'publication']];
    var total = parts.reduce(function (a, p) { return a + (num(detail[p[0]]) || 0); }, 0);
    if (total === 0) { return ''; }
    return '<div class="stack" role="img" aria-label="Décomposition de la durée">' + parts.map(function (p, i) {
      var v = num(detail[p[0]]) || 0;
      return '<i class="s' + i + '" style="width:' + (v / total * 100).toFixed(1) + '%" title="' + esc(p[1]) + ' ' + esc(v) + ' ms"></i>';
    }).join('') + '</div><div class="legend">attente · modèle · publication</div>';
  }
`;
