export const UI_LOGIN_MARKUP = String.raw`<div class="login-box">
      <form class="login" id="mail">
        <label for="email">Email Kisso</label>
        <input id="email" type="email" autocomplete="username" placeholder="prenom@kissohq.com" required aria-describedby="mailhint" />
        <p class="hint" id="mailhint" role="status">Tu reçois un code à 6 chiffres, valable 10 minutes.</p>
        <button id="send" class="primary" type="submit">Recevoir un code</button>
      </form>
      <form class="login" id="codeform" hidden>
        <label for="code">Code reçu par email</label>
        <input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-describedby="codehint" />
        <p class="hint" id="codehint" role="status"></p>
        <button id="verify" class="primary" type="submit">Se connecter</button>
        <button id="again" type="button">Changer d’email</button>
      </form>
      <details class="admin">
        <summary>Accès administrateur par jeton</summary>
        <form class="login" id="auth">
          <label for="token">Jeton du tableau de bord</label>
          <div class="field">
            <input id="token" type="password" autocomplete="current-password" required aria-describedby="hint" />
            <button id="reveal" type="button">Afficher le jeton</button>
          </div>
          <p class="hint" id="hint">Fourni par l’administrateur. Il reste dans cet onglet et s’efface à sa fermeture.</p>
          <button id="go" class="primary" type="submit" disabled>Ouvrir</button>
        </form>
      </details>
    </div>`;
