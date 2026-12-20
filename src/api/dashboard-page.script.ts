import { UI_COMMON_SCRIPT } from './dashboard-ui/ui-common.script';
import { UI_SESSION_SCRIPT } from './dashboard-ui/ui-session.script';

export const DASHBOARD_SCRIPT = String.raw`(function () {
  var FAMILIES = [
    ['onboarding', 'Progression et complétion',
     "L'entonnoir révèle où les gens s'arrêtent. ⚠️ Celui demandé — « par étape d'onboarding » — n'existe pas : le suivi de tâches a été supprimé le 2026-08-14 et il ne reste qu'une étape. Ce qu'on montre est l'entonnoir réel du produit, de la présence dans le workspace à l'entretien rempli."],
    ['engagement', 'Engagement des utilisateurs',
     "Un faible taux de réponse signale un manque de clarté. À lire avec sa réserve : on mesure une CONTINUATION, et quelqu'un qui obtient sa réponse du premier coup et s'arrête compte comme n'ayant pas répondu."],
    ['ai', "Performance de l'IA",
     "Ce que ce produit peut dire de lui-même, et ce qu'il ne peut pas. La part des réponses sans modèle est une estimation dont la formule est affichée ; la latence et les réponses requalifiées sont mesurées à l'exécution puis jetées."],
    ['health', 'Santé technique',
     "Au-delà d'une dizaine de secondes, la lenteur devient une mauvaise impression. La latence n'est pas ici : elle est mesurée à chaque run et n'est écrite dans aucune table."],
    ['satisfaction', 'Satisfaction et feedback',
     "Aucune de ces trois mesures n'a de source, et c'est le cas où afficher un zéro serait le plus coûteux : personne ne vérifie « satisfaction : 0 % » — on en conclut que les gens sont mécontents, pas que la question n'a jamais été posée."],
    ['live', 'Activité en temps réel',
     "Suivre une cohorte, repérer un pic, voir un fil s'ouvrir. Le flux ne transporte AUCUN contenu de message : horodatage, rôle, agent, longueur, empreinte de la conversation."]
  ];

${UI_COMMON_SCRIPT}${UI_SESSION_SCRIPT}
  var timer = null, paused = false;

  function feedTable(feed) {
    if (!feed.length) return '<div class="state-box">Aucun tour dans la fenêtre. Dès qu’une conversation aura lieu, elle apparaîtra ici.</div>';
    var rows = feed.map(function (e) {
      var d = new Date(e.at);
      return '<tr><td>' + esc(d.toISOString().slice(11, 19)) + '</td>'
        + '<td class="role-' + esc(e.kind) + '">' + esc(e.kind) + '</td>'
        + '<td>' + esc(e.agentId || '—') + '</td>'
        + '<td>' + esc(e.conversationRef) + '</td>'
        + '<td>' + esc(e.length) + ' car.</td></tr>';
    }).join('');
    return '<div class="feed"><table><caption>Derniers tours, sans aucun contenu de message</caption><thead><tr>'
      + '<th scope="col">Heure (UTC)</th><th scope="col">Rôle</th><th scope="col">Agent</th>'
      + '<th scope="col">Fil</th><th scope="col">Taille</th>'
      + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function section(f, data) {
    var metrics = data.metrics.filter(function (m) { return m.family === f[0]; });
    if (!metrics.length) return '';
    var html = '<h2>' + esc(f[1]) + '</h2><details class="why"><summary>Comment lire cette section</summary><p>'
      + f[2] + '</p></details><div class="grid">' + metrics.map(card).join('') + '</div>';
    return f[0] === 'live' ? html + '<h2>Flux récent</h2>' + feedTable(data.feed) : html;
  }

  function render(data) {
    $('win').textContent = data.windowHours;
    $('livewin').textContent = data.liveWindowMinutes;
    $('rail').textContent = 'INSTANTANÉ ' + data.at.slice(0, 19).replace('T', ' ') + ' UTC';
    var html = data.unreadableTables.length
      ? '<p class="note"><b>Tables illisibles sur cette base :</b> ' + esc(data.unreadableTables.join(', '))
        + '. Les mesures qui en dépendent sont marquées indisponibles ; les autres sont intactes.</p>' : '';
    $('main').innerHTML = html + FAMILIES.map(function (f) { return section(f, data); }).join('');
  }

  function refused(out) {
    var missing = out.s === 503 && out.b.reason === 'dashboard_token_not_configured';
    setAuthed(false);
    setState('bad', missing ? 'Route fermée' : 'Jeton refusé');
    failure(missing ? 'Le serveur n’a pas de jeton configuré : la route refuse de servir.'
      : 'Ce jeton n’est pas accepté. Vérifie-le puis réessaie.');
  }

  function poll() {
    var token = sessionStorage.getItem('marcel.dashboard');
    if (!token) { setState('idle', 'Jeton requis'); return; }
    loading();
    fetch('/dashboard/metrics', { headers: { authorization: 'Bearer ' + token } })
      .then(function (res) { return res.json().then(function (b) { return { s: res.status, b: b }; }); })
      .then(function (out) {
        if (out.s === 401 || out.s === 503 && out.b.reason === 'dashboard_token_not_configured') return refused(out);
        if (!out.b.ok) { setAuthed(true); setState('bad', 'Lecture impossible'); return failure('La lecture a échoué côté serveur. Réessaie dans un instant.'); }
        setAuthed(true); setState(paused ? 'idle' : 'live', paused ? 'En pause' : 'En direct');
        render(out.b); stamp();
      })
      .catch(function () { setState('bad', 'Injoignable'); failure('Le serveur ne répond pas. Vérifie ta connexion.'); });
  }

  function start() {
    if (timer) clearInterval(timer);
    poll();
    if (!paused) timer = setInterval(poll, 15000);
  }

  initCommon(start);
  $('pause').onclick = function () {
    paused = !paused;
    $('pause').textContent = paused ? 'Reprendre' : 'Pause';
    start();
  };
  if (sessionStorage.getItem('marcel.dashboard')) start();
})();
`;
