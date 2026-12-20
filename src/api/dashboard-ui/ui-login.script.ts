export const UI_LOGIN_SCRIPT = String.raw`
  var pendingMail = '';

  function postJson(path, body) {
    return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) { return res.json().then(function (b) { return { s: res.status, b: b }; }); });
  }

  function showCode(on) {
    $('mail').hidden = on; $('codeform').hidden = !on;
    if (on) $('code').focus(); else $('email').focus();
  }

  function mailFailure(status) {
    if (status === 429) return 'Trop de demandes. Réessaie dans une heure.';
    if (status === 503) return 'La connexion par email n’est pas configurée.';
    return 'Saisis une adresse email valide.';
  }

  function sendCode(e) {
    e.preventDefault();
    var mail = $('email').value.trim(); $('send').disabled = true;
    postJson('/dashboard/login/request', { email: mail }).then(function (o) {
      $('send').disabled = false;
      if (o.s !== 200) { $('mailhint').textContent = mailFailure(o.s); return; }
      pendingMail = mail;
      $('codehint').textContent = 'Si ' + mail + ' est autorisée, un code vient d’être envoyé.';
      showCode(true);
    }).catch(function () { $('send').disabled = false; $('mailhint').textContent = 'Le serveur ne répond pas.'; });
  }

  function checkCode(e) {
    e.preventDefault(); $('verify').disabled = true;
    postJson('/dashboard/login/verify', { email: pendingMail, code: $('code').value.trim() }).then(function (o) {
      $('verify').disabled = false;
      if (o.s === 200) { sessionStorage.setItem(TOKEN_KEY, o.b.token); $('code').value = ''; start(); return; }
      $('codehint').textContent = o.s === 429 ? 'Trop d’essais. Réessaie dans une heure.' : 'Code invalide ou expiré. Redemande un code.';
    }).catch(function () { $('verify').disabled = false; $('codehint').textContent = 'Le serveur ne répond pas.'; });
  }

  function initLogin() {
    $('mail').onsubmit = sendCode;
    $('codeform').onsubmit = checkCode;
    $('again').onclick = function () { showCode(false); };
  }
`;
