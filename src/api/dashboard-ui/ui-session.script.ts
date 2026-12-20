export const UI_SESSION_SCRIPT = String.raw`
  function setState(kind, text) {
    $('state').className = 'status ' + kind;
    $('state').textContent = text;
  }

  function setAuthed(on) { document.body.classList.toggle('authed', on); $('go').disabled = false; }

  function loading() {
    if ($('main').children.length) return;
    $('main').innerHTML = '<div class="grid" aria-hidden="true">'
      + '<div class="card skel"></div><div class="card skel"></div><div class="card skel"></div></div>';
  }

  function failure(text) {
    if (!$('main').querySelector('.card:not(.skel)')) {
      $('main').innerHTML = '<div class="state-box bad"><p>' + esc(text) + '</p>'
        + '<button id="retry" class="primary">Réessayer</button></div>';
      $('retry').onclick = function () { start(); };
    }
  }

  function tick() {
    if (!lastAt) return;
    var s = Math.round((Date.now() - lastAt) / 1000);
    $('updated').textContent = 'Mis à jour il y a ' + (s < 60 ? s + ' s' : Math.round(s / 60) + ' min');
  }

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    try { localStorage.setItem('marcel.theme', mode); } catch (e) {}
  }

  function toggleTheme() {
    var root = document.documentElement, t = root.getAttribute('data-theme');
    var dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
    applyTheme(dark ? 'light' : 'dark');
  }

  function initCommon(onLogin) {
    try { var saved = localStorage.getItem('marcel.theme'); if (saved) applyTheme(saved); } catch (e) {}
    $('auth').onsubmit = function (e) {
      e.preventDefault();
      var v = $('token').value.trim();
      if (v) sessionStorage.setItem('marcel.dashboard', v);
      $('token').value = '';
      onLogin();
    };
    $('theme').onclick = toggleTheme;
    $('logout').onclick = function () {
      sessionStorage.removeItem('marcel.dashboard');
      location.reload();
    };
    setInterval(tick, 5000);
  }

  function stamp() { lastAt = Date.now(); tick(); }
`;
