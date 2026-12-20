export const UI_POLL_SCRIPT = String.raw`
  function refused(out) {
    var missing = out.s === 503;
    setAuthed(false);
    setState('bad', missing ? 'Route fermée' : 'Connexion refusée');
    failure(missing ? 'Le serveur n’a pas de jeton configuré : la route refuse de servir.'
      : 'Ta session a expiré ou le jeton n’est pas accepté. Reconnecte-toi.');
  }

  function denied() {
    setAuthed(true); setState('bad', 'Accès refusé');
    failure('Ton compte n’a pas accès à cette page.');
  }

  function getJson(path) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
    var headers = { authorization: 'Bearer ' + sessionStorage.getItem(TOKEN_KEY) };
    return fetch(path, { headers: headers, signal: ctl.signal })
      .then(function (res) { return res.json().then(function (b) { clearTimeout(t); return { s: res.status, b: b }; }); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  function pollData(path, render) {
    if (!sessionStorage.getItem(TOKEN_KEY)) { setState('idle', 'Connexion requise'); return; }
    loading();
    getJson(path).then(function (out) {
      if (out.s === 403) return denied();
      if (out.s === 401 || out.s === 503 && out.b.reason === 'dashboard_token_not_configured') return refused(out);
      if (!out.b.ok) { setAuthed(true); setState('bad', 'Lecture impossible'); return failure('La lecture a échoué côté serveur. Réessaie dans un instant.'); }
      setAuthed(true); setState(paused ? 'idle' : 'live', paused ? 'En pause' : 'En direct');
      render(out.b); stamp();
    }).catch(function (e) {
      setState('bad', 'Injoignable');
      failure(e && e.name === 'AbortError' ? 'Le serveur met trop de temps à répondre. Réessaie.' : 'Le serveur ne répond pas. Vérifie ta connexion.');
    });
  }

  function start() {
    if (timer) clearInterval(timer);
    pollFn();
    if (!paused) timer = setInterval(pollFn, everyMs);
  }
`;
