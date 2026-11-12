# Journal du refactor — quatre règles de structure

Une ligne par lot. Les compteurs sortent de `npm run structure` et ne sont jamais recopiés à la main.

| Compteur (`src/`) | Départ (2026-11-11) |
| --- | --- |
| Fichiers au-dessus de 100 lignes | 122 |
| Fichiers portant plus de 5 fonctions | 84 |
| Fonctions au-dessus de 20 lignes | 350 |
| Dossiers au-dessus de 10 fichiers | 8 |
| Fichiers enfreignant au moins une règle | 235 sur 410 |

## Lots

| Date | Lot | Commit | Écarts restants (`src/`) | Vérification |
| --- | --- | --- | --- | --- |
| 2026-11-12 | Sécurité : dépendances ciblées (23 → 17 vulnérabilités après retour arrière sur `sanitize-html`), politique de contenu sur les deux pages, jeton de 32 caractères minimum, CI durcie | `4451408` | inchangés | typecheck 0, lint 0/0, 256 fichiers / 3 406 tests, build vert, Chrome sans interface |
| 2026-11-12 | **Panne et correctif** : `sanitize-html` 2.18.1 tirait un `htmlparser2` en module ES seul, refusé par Vercel (500 pendant ~2 min, retour arrière). Version épinglée ; le contrôle du bundle interdit désormais `require()` d'un module ES | voir git | inchangés | contrôle rejoué sur l'arbre fautif (rouge) puis corrigé (vert) |
| 2026-11-12 | Outil de mesure `scripts/structure/`, test-cliquet, deux règles au lint, ADR-008 | voir git | 235 fichiers, 350 fonctions longues, 8 dossiers (`src/`) | 8 tests de l'outil |
