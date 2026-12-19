export const BOOKING_SCRIPT = String.raw`(function () {
  var $ = function (id) { return document.getElementById(id); };
  var base = location.pathname.replace(/\/+$/, '');
  var picked = null;

  function say(text, bad) {
    var box = $('msg');
    box.textContent = text;
    box.className = bad ? 'bad' : 'ok';
  }

  function render(data) {
    $('job').textContent = (data.position || 'Entretien') + (data.location ? ' — ' + data.location : '');
    var list = $('slots');
    list.textContent = '';
    picked = null;
    data.slots.forEach(function (slot) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = slot.label;
      button.onclick = function () {
        picked = slot.id;
        Array.prototype.forEach.call(list.children, function (b) { b.className = ''; });
        button.className = 'on';
      };
      list.appendChild(button);
    });
    $('form').hidden = data.slots.length === 0;
    if (data.slots.length === 0) { say('Tous les créneaux sont pris.', true); }
  }

  function dead() {
    $('form').hidden = true;
    $('slots').textContent = '';
    say('Ce lien est invalide, expiré ou déjà utilisé.', true);
  }

  function load() {
    fetch(base + '/slots', { cache: 'no-store' }).then(function (r) {
      return r.ok ? r.json().then(render) : dead();
    }).catch(function () { say('Service indisponible, réessaie dans un instant.', true); });
  }

  $('go').onclick = function () {
    var name = $('name').value.trim(), email = $('email').value.trim();
    if (!picked) { say('Choisis un créneau.', true); return; }
    if (!name || !email) { say('Indique ton nom et ton adresse email.', true); return; }
    $('go').disabled = true;
    fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slotId: picked, name: name, email: email })
    }).then(function (r) {
      return r.json().then(function (body) { return { status: r.status, body: body }; });
    }).then(function (res) {
      $('go').disabled = false;
      if (res.status === 200) {
        $('form').hidden = true; $('slots').textContent = '';
        say('C’est réservé : ' + res.body.label + '. Un email de confirmation t’est envoyé.', false);
      } else if (res.status === 409) {
        render(res.body); say('Ce créneau vient d’être pris. Choisis-en un autre.', true);
      } else if (res.status === 404) { dead(); }
      else if (res.status === 429) { say('Trop de tentatives, réessaie dans une minute.', true); }
      else { say('Vérifie ton nom et ton adresse email.', true); }
    }).catch(function () { $('go').disabled = false; say('Service indisponible, réessaie.', true); });
  };

  load();
})();
`;
