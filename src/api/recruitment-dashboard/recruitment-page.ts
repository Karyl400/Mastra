import { DASHBOARD_STYLES } from '../dashboard-page.styles';
import { inlinePagePolicy } from '../../shared/security/content-security-policy';
import { RECRUITMENT_SCRIPT } from './recruitment-page.script';

const CHART_STYLES = `
  .chart { display: flex; align-items: flex-end; gap: 6px; padding: 1rem 0; overflow-x: auto; }
  .chart .col { display: flex; flex-direction: column; align-items: center; min-width: 38px; }
  .chart .bar { width: 22px; background: var(--verified); min-height: 2px; }
  .chart .n, .chart .d { font-family: var(--mono); font-size: 12px; color: var(--slate); }
`;

export const RECRUITMENT_PAGE = String.raw`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Marcel — recrutement</title>
<style>
${DASHBOARD_STYLES}${CHART_STYLES}</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="rail" id="rail">EN ATTENTE DU JETON</div>
    <h1>Marcel — recrutement</h1>
    <p class="lede">
      Lecture seule, <b>zéro token de modèle</b>. Aucun nom ni adresse de candidat n'est affiché :
      des nombres seulement. Une mesure que le produit ne sait pas faire le dit, et dit ce qu'il faudrait.
    </p>
    <div class="bar">
      <input id="token" type="password" placeholder="Jeton du tableau de bord" autocomplete="off" />
      <button id="go">Ouvrir</button>
      <span class="state" id="state">—</span>
    </div>
  </header>
  <main id="main"></main>
</div>
<script>
${RECRUITMENT_SCRIPT}</script>
</body>
</html>`;

export const RECRUITMENT_PAGE_POLICY = inlinePagePolicy(RECRUITMENT_PAGE, {
  allowStyleAttributes: true,
});
