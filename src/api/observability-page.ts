import { OBSERVABILITY_STYLES } from './observability-page.styles';
import { OBSERVABILITY_SCRIPT } from './observability-page.script';
import { inlinePagePolicy } from '../shared/security/content-security-policy';

export const OBSERVABILITY_PAGE = String.raw`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Marcel — observabilité</title>
<style>
${OBSERVABILITY_STYLES}</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Marcel fonctionne-t-il ?</h1>
    <p class="lede">Chaque signal pose une question, porte un seuil justifié et dit quoi faire s'il
    rougit. Un signal gris n'a pas assez d'observations pour conclure : ce n'est pas un vert.</p>
    <div class="bar">
      <input id="token" type="password" placeholder="Jeton du tableau de bord" autocomplete="off" />
      <button id="go">Ouvrir</button>
      <span class="state" id="state">—</span>
    </div>
    <div class="filters">
      <label>Fenêtre <select id="f-window"><option value="24h">24 h</option><option value="7d" selected>7 jours</option><option value="14d">14 jours</option></select></label>
      <label>Agent <select id="f-agent"><option value="all">tous</option></select></label>
      <label>Maillon <select id="f-link"><option value="all">tous</option></select></label>
      <label>Surface <select id="f-surface"><option value="all">toutes</option><option value="dm">DM</option><option value="channel">canal</option></select></label>
    </div>
    <nav id="tabs" class="tabs" aria-label="Plans"><a>Vue d’ensemble</a><a>Latence</a><a>Tokens et quota</a><a>Qualité</a><a>Outils</a><a>Routage</a><a>Fiabilité des modèles</a><a>Sécurité et accès</a><a>Sans modèle</a><a>Plateforme et dérive</a></nav>
    <div id="stale" class="stale" role="status"></div>
  </header>
  <main id="main"></main>
  <footer id="foot">Lecture seule, aucun appel de modèle, aucun contenu de message.</footer>
</div>
<script>
${OBSERVABILITY_SCRIPT}</script>
</body>
</html>`;

export const OBSERVABILITY_PAGE_POLICY = inlinePagePolicy(OBSERVABILITY_PAGE, {
  allowStyleAttributes: true,
});
