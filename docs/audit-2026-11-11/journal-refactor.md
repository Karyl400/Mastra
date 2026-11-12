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
| 2026-11-12 | **Panne et correctif** : `sanitize-html` 2.18.1 tirait un `htmlparser2` en module ES seul, refusé par Vercel (500 pendant ~2 min, retour arrière). Version épinglée ; le contrôle du bundle interdit désormais `require()` d'un module ES | `1b6308b` | inchangés | contrôle rejoué sur l'arbre fautif (rouge) puis corrigé (vert) |
| 2026-11-12 | Outil de mesure `scripts/structure/`, test-cliquet, deux règles au lint, ADR-008 | `1b6308b` | 235 fichiers, 350 fonctions longues, 8 dossiers (`src/`) | 8 tests de l'outil |
| 2026-11-12 | Outillage `scripts/refactor/` (extraction, déplacement, renommage par le service de langage de TypeScript ; `docs:refile` recale les titres de `docs/conception`) ; `npm run structure` détaille chaque racine. **Lot 1** : `src/shared/observability/` — 3 fichiers créés (`thread-key`, `tool-denial`, `entity-text`), les 7 fichiers du dossier conformes | `28d5425` | 232 fichiers ; 123 au-dessus de 100 lignes (dont `src/api/dashboard.route.ts`, 102 lignes, allongé par le lot sécurité) ; 82 à plus de 5 fonctions ; 349 fonctions longues ; 8 dossiers | typecheck 0, lint 0/0, 257 fichiers / 3 414 tests, madge : les 3 cycles connus (`import type`) |
| 2026-11-12 | **Lot 2a** : `src/features/observability/domain/services/` rangé par onglet — 24 fichiers déplacés dans `kit/`, `latency/`, `ops/`, `drift/`, `reliability/`, `quality/`, `usage/`, `overview/` ; `latency/signal-readings-service.ts` découpé, une fonction par signal (le repli des imports l'avait allongé de 8 lignes). Déplacement de fichiers en un seul passage par l'analyseur d'imports de TypeScript ([ADR-009](../adr/009-deplacement-de-fichiers-hors-du-service-de-langage.md)) ; garde-fou `mock-paths-resolve` | `43cccda` | 231 fichiers ; 122 au-dessus de 100 lignes ; 82 à plus de 5 fonctions ; 347 fonctions longues ; 7 dossiers | typecheck 0, lint 0/0, 258 fichiers / 3 416 tests, madge : 3 cycles connus ; banc d'équivalence : 3 240 instantanés identiques à ceux de `28d5425` |
| 2026-11-12 | **Lot 2b** : toute la feature `src/features/observability/` conforme. Lectures : une fonction par signal ou groupe de signaux, calcul rapatrié, ordre des signaux inchangé ; kit découpé (`reading-verdicts`, `reading-series`, `privacy-floor`, `run-costs`) ; tables du catalogue coupées en tranches contiguës ; assembleur de l'instantané en trois fichiers (`readings-registry`, `snapshot-facts`) ; dépôt Drizzle séparé en requêtes (`observability-queries`) et aiguillage des lignes (`audit-row-routing`). Outil : texte d'origine restauré après « Move to file », imports fusionnés, modificateurs `type` réparés (défaut du service de langage) ; `docs:refile` retire les titres de fichier restés vides (37 lignes vides retirées dans 5 pages). Bancs d'équivalence versionnés (`npm run equivalence:observability[-db]`) | consigné au lot suivant | 211 fichiers ; 110 au-dessus de 100 lignes ; 78 à plus de 5 fonctions ; 332 fonctions longues ; 7 dossiers | typecheck 0, lint 0/0, 258 fichiers / 3 416 tests, madge : 3 cycles connus, build vert (bundle, PDF, DOCX) ; bancs contre `43cccda` : 24 × 139 instantanés et 30 bases, 0 écart ; chacun vu rouge sur mutation |
