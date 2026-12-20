import { DASHBOARD_STYLES } from './dashboard-page.styles';
import { DASHBOARD_SCRIPT } from './dashboard-page.script';
import { inlinePagePolicy } from '../shared/security/content-security-policy';

export const DASHBOARD_PAGE = String.raw`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Marcel — activité en direct</title>
<style>
${DASHBOARD_STYLES}</style>
</head>
<body>
<a class="skip" href="#main">Aller au contenu</a>
<div class="wrap">
  <header>
    <div class="rail" id="rail">En attente du jeton</div>
    <h1>Marcel — activité sur la plateforme</h1>
    <p class="lede">
      Lecture seule, <b>zéro token de modèle</b> : chaque chiffre sort d'une requête SQL. Une
      mesure que ce produit ne sait pas faire n'affiche pas zéro : elle dit pourquoi elle est
      absente, et ce qu'il faudrait pour l'obtenir.
    </p>
    <div class="session">
      <form class="login" id="auth">
        <label for="token">Jeton du tableau de bord</label>
        <div class="field">
          <input id="token" type="password" autocomplete="current-password" required aria-describedby="hint" />
          <button id="reveal" type="button">Afficher le jeton</button>
        </div>
        <p class="hint" id="hint">Fourni par l’administrateur. Il reste dans cet onglet et s’efface à sa fermeture.</p>
        <button id="go" class="primary" type="submit" disabled>Ouvrir</button>
      </form>
      <div class="tools">
        <button id="pause" type="button">Mettre en pause</button>
        <button id="theme" type="button">Changer de thème</button>
        <button id="logout" type="button">Changer de jeton</button>
      </div>
      <span class="status idle" id="state" aria-live="polite">Jeton requis</span>
      <span class="updated" id="updated"></span>
    </div>
  </header>

  <main id="main"></main>

  <footer>
    Fenêtre glissante de <span id="win">24</span> h pour l'activité, <span id="livewin">60</span> min
    pour le direct. Rafraîchissement toutes les 15 s.
  </footer>
</div>

<script>
${DASHBOARD_SCRIPT}</script>
</body>
</html>`;

export const DASHBOARD_PAGE_POLICY = inlinePagePolicy(DASHBOARD_PAGE);
