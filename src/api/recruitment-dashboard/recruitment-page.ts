import { UI_LOGIN_MARKUP } from '../dashboard-ui/ui-login.markup';
import { DASHBOARD_STYLES } from '../dashboard-page.styles';
import { inlinePagePolicy } from '../../shared/security/content-security-policy';
import { RECRUITMENT_SCRIPT } from './recruitment-page.script';
import { CHART_STYLES } from './recruitment-page.styles';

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
    <div class="rail" id="rail">En attente de connexion</div>
    <h1>Marcel — recrutement</h1>
    <p class="lede">
      Cette page montre où en sont les entretiens organisés avec Marcel : combien sont prévus, combien
      d’invitations attendent une validation, et si le suivi (rappels, agenda, avis) fonctionne.
      Elle ne montre que des nombres : jamais le nom ni l’adresse d’un candidat.
    </p>
    <details class="guide">
      <summary>Besoin d’aide pour lire cette page ?</summary>
      <ul>
        <li><b>Rien à saisir ni à cliquer :</b> les chiffres se mettent à jour seuls toutes les 30 secondes. Le bouton « Mettre en pause » les fige.</li>
        <li><b>Chaque carte</b> porte un titre, un grand chiffre, une phrase qui dit ce qu’il compte et, quand c’est utile, une ligne « À faire ».</li>
        <li><b>« Pas encore »</b> veut dire que la mesure marche mais qu’il n’y a encore rien à compter. <b>« Non mesuré »</b> veut dire que la mesure n’existe pas encore, avec la raison en dessous.</li>
        <li><b>Accès :</b> réservé aux managers et aux recruteurs de Kisso. Entre ton email Kisso, puis le code à 6 chiffres reçu par email.</li>
      </ul>
    </details>
    <div class="session">
      ${UI_LOGIN_MARKUP}
      <div class="tools">
        <button id="pause" type="button">Mettre en pause</button>
        <button id="theme" type="button">Changer de thème</button>
        <button id="logout" type="button">Se déconnecter</button>
      </div>
      <span class="status idle" id="state" aria-live="polite">Connexion requise</span>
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
