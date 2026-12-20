export const UI_SESSION_SCRIPT = String.raw`
  var paused = false, timer = null, pollFn = null, everyMs = 15000, lastHtml = '';
  var TOKEN_KEY = 'marcel.dashboard', TIMEOUT_MS = 10000;

  function setState(kind, text) {
    $('state').className = 'status ' + kind;
    $('state').textContent = text;
  }

  function setAuthed(on) { document.body.classList.toggle('authed', on); }
  function setRail(at) { $('rail').textContent = 'Instantané du ' + at.slice(0, 10) + ' à ' + at.slice(11, 16) + ' UTC'; }

  function swap(html) {
    if (html === lastHtml) return;
    lastHtml = html;
    var main = $('main'), keys = {}, y = window.scrollY, focus = document.activeElement;
    var focusKey = focus && focus.tagName === 'SUMMARY' ? focus.textContent : null;
    [].forEach.call(main.querySelectorAll('details'), function (d) { keys[d.textContent.slice(0, 40)] = d.open; });
    main.innerHTML = html;
    [].forEach.call(main.querySelectorAll('details'), function (d) {
      var k = d.textContent.slice(0, 40);
      if (k in keys) d.open = keys[k];
      if (focusKey !== null && d.firstChild.textContent === focusKey) d.firstChild.focus({ preventScroll: true });
    });
    window.scrollTo(0, y);
  }

  function loading() {
    if ($('main').children.length) return;
    $('main').innerHTML = '<div class="grid" aria-hidden="true">'
      + '<div class="card skel"></div><div class="card skel"></div><div class="card skel"></div></div>';
  }

  function failure(text) {
    if (!$('main').querySelector('.card:not(.skel)')) {
      lastHtml = '';
      $('main').innerHTML = '<div class="state-box bad" role="alert"><p>' + esc(text) + '</p>'
        + '<button id="retry" class="primary" type="button">Réessayer</button></div>';
      $('retry').onclick = function () { start(); };
    }
  }

  function tick() {
    if (!lastAt) return;
    var s = Math.round((Date.now() - lastAt) / 1000);
    $('updated').textContent = 'Mis à jour il y a ' + (s < 60 ? s + ' s' : Math.round(s / 60) + ' min');
    $('updated').title = new Date(lastAt).toLocaleString('fr-FR');
  }

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    try { localStorage.setItem('marcel.theme', mode); } catch (e) {}
  }

  function toggleTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    var dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
    applyTheme(dark ? 'light' : 'dark');
  }

  function syncGo() { $('go').disabled = !$('token').value.trim(); }

  function initCommon(poll, ms) {
    pollFn = poll; everyMs = ms;
    try { var saved = localStorage.getItem('marcel.theme'); if (saved) applyTheme(saved); } catch (e) {}
    ['input', 'change', 'keyup'].forEach(function (ev) { $('token').addEventListener(ev, syncGo); });
    $('auth').onsubmit = function (e) {
      e.preventDefault();
      var v = $('token').value.trim();
      if (v) sessionStorage.setItem(TOKEN_KEY, v);
      $('token').value = ''; syncGo();
      start();
    };
    $('reveal').onclick = function () {
      var show = $('token').type === 'password';
      $('token').type = show ? 'text' : 'password';
      $('reveal').textContent = show ? 'Masquer le jeton' : 'Afficher le jeton';
    };
    $('pause').onclick = function () {
      paused = !paused;
      $('pause').textContent = paused ? 'Reprendre' : 'Mettre en pause';
      start();
    };
    $('theme').onclick = toggleTheme;
    initLogin();
    $('logout').onclick = function () { sessionStorage.removeItem(TOKEN_KEY); location.reload(); };
    setInterval(tick, 5000);
    syncGo();
    if (sessionStorage.getItem(TOKEN_KEY)) start();
  }

  function stamp() { lastAt = Date.now(); tick(); }
`;
