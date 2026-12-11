# ADR-011 : Hébergement — bascule de Vercel vers Dokploy

## Statut

Accepté — 2026-12-11. Bascule effectuée pour Slack ; l'ancien déploiement Vercel n'est pas encore
désactivé (voir Conséquences).

## Contexte

Le projet était déployé sur Vercel (`@mastra/deployer-vercel`), architecture décrite dans
`CLAUDE.md` : fonction serverless, portier d'ACK Slack distinct, cron Vercel, bundle élagué par
atteignabilité. Le propriétaire a demandé un hébergement sur son propre serveur, géré par Dokploy.

## Décision

- Un second mode de déploiement, **processus Node permanent** : `DEPLOY_TARGET=node` retire le
  `VercelDeployer` (`src/mastra/index.ts`). Sans cette variable, le comportement Vercel est inchangé.
- Image `Dockerfile` en deux étages (build `npx mastra build`, exécution `node
  .mastra/output/index.mjs`, port 4111), avec `public/` copié dans l'image : sur Vercel le CDN sert
  les fichiers statiques avant la fonction, sur Dokploy rien ne le fait.
- La vidéo d'accueil est servie par une route applicative avec prise en charge des plages d'octets
  (`src/features/onboarding/infrastructure/handlers/onboarding-video.route.ts`) ; son URL est
  déduite de `PUBLIC_BASE_URL` hors Vercel.
- Les URL Slack (`/slack/events`, `/slack/interactions`) pointent vers
  `https://marcel.zero.labs.kisso.app`. Sur un processus permanent, le portier d'ACK n'a plus de
  raison d'être : le démarrage à froid qui le justifiait n'existe pas.
- Le cron quotidien des rappels est une tâche Dokploy (`rappels-quotidiens`, `0 6 * * *`). La prise
  atomique des rappels (`UPDATE … rowsAffected`) rend sans danger l'exécution simultanée des deux
  crons pendant la transition.

## Alternatives écartées

- **Rester sur Vercel** : refusé par le propriétaire, qui veut maîtriser l'hébergement.
- **Un conteneur par mode de déploiement** : un seul code, deux cibles pilotées par une variable,
  évite de faire diverger deux branches.

## Conséquences

- Les affirmations de `CLAUDE.md` propres à Vercel (portier d'ACK, élagage du bundle, `maxDuration`,
  cron Vercel) décrivent le mode Vercel et restent exactes pour lui seul.
- Ouvert : couper le cron Vercel (`vercel.json`), puis désactiver le déploiement Vercel une fois le
  test réel dans Slack passé. Suivi dans `TODO.md`, section « [0 DOKPLOY] ».
- La latence de `/slack/events` doit rester sous les 3 s de Slack ; une première sonde en a mesuré 3
  à 7 s juste après un démarrage, 0,6 s ensuite.
