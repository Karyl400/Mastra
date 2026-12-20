import { DASHBOARD_STYLES } from '../dashboard-page.styles';
import { inlinePagePolicy } from '../../shared/security/content-security-policy';
import { RECRUITMENT_SCRIPT } from './recruitment-page.script';

const CHART_STYLES = `
  .chart-box { background: var(--surface); border-radius: var(--radius); box-shadow: var(--shadow); padding: 1.5rem 1.5rem .75rem; }
  .chart { display: flex; align-items: flex-end; gap: .5rem; height: 9rem; overflow-x: auto; }
  .chart .col { flex: 1 0 2.25rem; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; }
  .chart .bar { width: 100%; max-width: 1.75rem; background: var(--brand); border-radius: var(--radius) var(--radius) 0 0; min-height: 3px; opacity: .7; }
  .chart .col.today .bar { opacity: 1; }
  .chart .col.zero .bar { background: var(--line); opacity: 1; }
  .chart .n { font-size: .875rem; font-weight: 700; font-variant-numeric: tabular-nums; margin-bottom: .25rem; }
  .chart .col.zero .n { color: var(--faint); font-weight: 500; }
  .axis { display: flex; gap: .5rem; border-top: 1px solid var(--line); padding-top: .5rem; overflow-x: auto; }
  .axis .d { flex: 1 0 2.25rem; text-align: center; font-size: .75rem; color: var(--faint); line-height: 1.2; }
  .axis .d.today { color: var(--brand); font-weight: 700; }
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
<a class="skip" href="#main">Aller au contenu</a>
<div class="wrap">
  <header>
    <div class="rail" id="rail">En attente du jeton</div>
    <h1>Marcel — recrutement</h1>
    <p class="lede">
      Lecture seule, <b>zéro token de modèle</b>. Aucun nom ni adresse de candidat n'est affiché :
      des nombres seulement. Une mesure que le produit ne sait pas faire le dit, et dit ce qu'il faudrait.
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
</div>
<script>
${RECRUITMENT_SCRIPT}</script>
</body>
</html>`;

export const RECRUITMENT_PAGE_POLICY = inlinePagePolicy(RECRUITMENT_PAGE, {
  allowStyleAttributes: true,
});
