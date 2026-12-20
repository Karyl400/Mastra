import { UI_COMMON_SCRIPT } from './dashboard-ui/ui-common.script';
import { UI_SESSION_SCRIPT } from './dashboard-ui/ui-session.script';
import { UI_POLL_SCRIPT } from './dashboard-ui/ui-poll.script';
import { UI_LOGIN_SCRIPT } from './dashboard-ui/ui-login.script';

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

${UI_COMMON_SCRIPT}${UI_POLL_SCRIPT}${UI_LOGIN_SCRIPT}${UI_SESSION_SCRIPT}
  var HERO = ['live.activeUsers', 'live.openConversations', 'onboarding.completionRate', 'engagement.messages'];
  var KINDS = { user: 'Personne', assistant: 'Marcel', audit: 'Système' };
  var AGENTS = { onboardingOrchestrator: 'Accueil', notificationAgent: 'Notifications', knowledgeAgent: 'Connaissance', recruitmentAgent: 'Recrutement' };

  function feedTable(feed) {
    if (!feed.length) return '<div class="state-box">Aucun échange dans la fenêtre. Dès qu’une conversation aura lieu, elle apparaîtra ici.</div>';
    var rows = feed.map(function (e) {
      var d = new Date(e.at);
      return '<tr><td>' + esc(d.toISOString().slice(11, 19)) + '</td>'
        + '<td class="role-' + esc(e.kind) + '">' + esc(KINDS[e.kind] || e.kind) + '</td>'
        + '<td>' + esc(AGENTS[e.agentId] || e.agentId || '—') + '</td>'
        + '<td>' + esc(e.conversationRef) + '</td>'
        + '<td class="num">' + esc(e.length) + ' car.</td></tr>';
    }).join('');
    return '<div class="feed"><table><caption>Derniers échanges, sans aucun contenu de message</caption><thead><tr>'
      + '<th scope="col">Heure (UTC)</th><th scope="col">Rôle</th><th scope="col">Agent</th>'
      + '<th scope="col">Fil</th><th scope="col" class="num">Taille</th>'
      + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function section(f, data) {
    var metrics = data.metrics.filter(function (m) { return m.family === f[0] && HERO.indexOf(m.key) < 0; });
    if (!metrics.length) return '';
    var html = '<h2>' + esc(f[1]) + '</h2><details class="why"><summary>Comment lire cette section</summary><p>'
      + f[2] + '</p></details><div class="grid">' + metrics.map(card).join('') + '</div>';
    return f[0] === 'live' ? html + '<h2>Les derniers échanges</h2>' + feedTable(data.feed) : html;
  }

  function hero(data) {
    var cards = HERO.map(function (k) { return data.metrics.filter(function (m) { return m.key === k; })[0]; }).filter(Boolean);
    return '<h2>En ce moment</h2><p class="section-note">Les quatre mesures à regarder en premier.</p><div class="grid hero">'
      + cards.map(card).join('') + '</div>';
  }

  function render(data) {
    $('win').textContent = data.windowHours;
    $('livewin').textContent = data.liveWindowMinutes;
    setRail(data.at);
    var html = data.unreadableTables.length
      ? '<p class="note"><b>Tables illisibles sur cette base :</b> ' + esc(data.unreadableTables.join(', '))
        + '. Les mesures qui en dépendent sont marquées indisponibles ; les autres sont intactes.</p>' : '';
    swap(html + hero(data) + FAMILIES.map(function (f) { return section(f, data); }).join(''));
  }

  initCommon(function () { pollData('/dashboard/metrics', render); }, 15000);
})();
`;
