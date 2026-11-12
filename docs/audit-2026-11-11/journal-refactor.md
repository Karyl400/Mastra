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
| 2026-11-12 | Sécurité : dépendances ciblées (23 → 16 vulnérabilités), politique de contenu sur les deux pages, jeton de 32 caractères minimum, CI durcie | à suivre | inchangés | typecheck 0, lint 0/0, 256 fichiers / 3 406 tests, build vert, Chrome sans interface |
