import { OBSERVABILITY_STYLES } from './observability-page.styles';
import { OBSERVABILITY_SCRIPT } from './observability-page.script';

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
    <div id="band" class="band"></div>
  </header>
  <main id="main"></main>
  <footer id="foot">Lecture seule, aucun appel de modèle, aucun contenu de message.</footer>
</div>
<script>
${OBSERVABILITY_SCRIPT}</script>
</body>
</html>`;
