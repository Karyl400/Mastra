import { inlinePagePolicy } from '../../shared/security/content-security-policy';
import { BOOKING_SCRIPT } from './booking-page.script';

const STYLES = `
  body { font-family: system-ui, sans-serif; margin: 0; background: #f6f5f1; color: #1d2a2a; }
  .wrap { max-width: 520px; margin: 3rem auto; padding: 0 1rem; }
  h1 { font-size: 1.4rem; margin: 0 0 .25rem; }
  #job { color: #5b6a6a; margin: 0 0 1.5rem; }
  #slots button { display: block; width: 100%; text-align: left; padding: .8rem 1rem; margin: 0 0 .5rem; border: 1px solid #c9d1d1; background: #fff; border-radius: 6px; font-size: 1rem; cursor: pointer; }
  #slots button.on { border-color: #1f6f5c; background: #e6f2ee; }
  input { display: block; width: 100%; box-sizing: border-box; padding: .7rem; margin: 0 0 .6rem; border: 1px solid #c9d1d1; border-radius: 6px; font-size: 1rem; }
  #go { padding: .8rem 1.4rem; border: 0; border-radius: 6px; background: #1f6f5c; color: #fff; font-size: 1rem; cursor: pointer; }
  #go:disabled { opacity: .5; }
  #msg.bad { color: #a12d2d; } #msg.ok { color: #1f6f5c; font-weight: 600; }
`;

export const BOOKING_PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Réserver un entretien</title>
<style>${STYLES}</style>
</head>
<body>
<div class="wrap">
  <h1>Réserver un entretien</h1>
  <p id="job"></p>
  <div id="slots"></div>
  <div id="form" hidden>
    <input id="name" type="text" maxlength="80" placeholder="Ton nom" autocomplete="name" />
    <input id="email" type="email" maxlength="120" placeholder="Ton adresse email" autocomplete="email" />
    <button id="go" type="button">Réserver</button>
  </div>
  <p id="msg"></p>
</div>
<script>${BOOKING_SCRIPT}</script>
</body>
</html>`;

export const BOOKING_PAGE_POLICY = inlinePagePolicy(BOOKING_PAGE);
