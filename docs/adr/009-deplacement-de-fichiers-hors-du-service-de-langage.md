# ADR-009 : Déplacer les fichiers par l'analyseur d'imports de TypeScript, en un seul passage

## Statut

Accepté — 2026-11-12. Précise l'[ADR-008](008-regles-de-structure-du-code.md) §4 pour l'un des trois
gestes ; les deux autres sont inchangés.

## Contexte

L'ADR-008 §4 fait effectuer les trois gestes du refactor — extraire une fonction, déplacer des
déclarations, déplacer un fichier — par le service de langage de TypeScript.

Pour le troisième, le service de langage offre `getEditsForFileRename`. Mesuré le 2026-11-12 sur ce
dépôt, pendant le rangement de `src/features/observability/domain/services/` : **cinq fichiers
déplacés en une quinzaine de minutes**, soit environ trois minutes par fichier, processus lié au
processeur (1,7 Go, pas de pression mémoire). Chaque déplacement change l'ensemble des fichiers du
programme : le service reconstruit alors le programme et son vérificateur de types avant de
calculer la moindre réécriture. Le refactor compte plusieurs centaines de déplacements ; à ce
rythme, des heures de calcul, pendant lesquelles l'arbre est inutilisable.

Deux défauts s'ajoutent à la lenteur :

- **les chaînes de `vi.mock` ne sont pas réécrites** — ce ne sont pas des imports pour le
  compilateur ;
- et un chemin de `vi.mock` qui ne résout plus **ne fait pas échouer son test** : constaté le même
  jour par un test sonde, Vitest charge alors le vrai module, base de données et journal compris.

## Décision

Le déplacement de fichiers est fait par `scripts/refactor/paths/`, **en un seul passage pour tous
les déplacements d'un plan** :

1. Chaque import est trouvé par l'analyseur de TypeScript (`ts.preProcessFile` : `import`,
   `export … from`, `import()`, `require()`, `import type`), plus les chaînes relatives de
   `vi.mock`, `vi.doMock`, `vi.importActual`, `vi.importMock`, `vi.unmock`.
2. Chaque chemin est résolu par `ts.resolveModuleName` avec les options de `tsconfig.json` — la
   résolution du compilateur, pas une devinette d'extensions.
3. La position de chaque chaîne est **vérifiée** avant réécriture : `preProcessFile` désigne le
   guillemet ouvrant et non le texte, et un décalage d'un caractère aurait corrompu chaque import.
   Une position inattendue fait refuser le plan entier.
4. Toutes les réécritures sont calculées en mémoire, et les déplacements validés (source présente,
   cible absente, aucune cible en double) **avant la première écriture**. Ensuite seulement les
   fichiers sont réécrits puis déplacés.
5. L'entrée de `scripts/structure/baseline.json` suit le fichier déplacé : renommer n'est pas
   créer une dette.

Extraire une fonction et déplacer des déclarations restent confiés au service de langage : ces
gestes demandent la sémantique (variables capturées, références), ce qu'un analyseur d'imports
n'a pas.

## Vérification

Les cinq déplacements faits par le service de langage avant son arrêt ont été rejoués par le
nouvel outil, sans formatage : **les 23 fichiers touchés sont identiques à l'octet près**, en
0,6 s. Le lot complet (24 déplacements) a pris 0,5 s ; typecheck et suite verts ensuite.

`tests/unit/quality/mock-paths-resolve.test.ts` vérifie désormais que chaque chemin relatif de
`vi.mock` désigne un fichier qui existe ; il rougit sur un chemin périmé injecté.

## Options écartées

- **Garder le service de langage et attendre.** Des heures de calcul pour un résultat identique.
- **Accélérer l'hôte du service de langage** (cache de résolution, ensemble de fichiers figé
  d'avance). Possible, mais la reconstruction du vérificateur de types reste due à chaque version
  du programme, et `vi.mock` resterait hors de portée.
- **Réécrire les imports par expressions régulières.** Pas de résolution réelle : `./x` désigne
  `x.ts`, `x/index.ts` ou `x.mts` selon le disque, et une erreur s'y fait en silence.

## Conséquences

- Un déplacement de dossier entier coûte une seconde ; ranger par thème n'est plus un coût.
- L'outil ne voit que les fichiers de `tsconfig.json` (`src`, `tests`, `scripts`). Un chemin cité
  en texte — `package.json`, configuration, documentation — se cherche toujours avant de déplacer.
- Les titres de `docs/conception` restent recalés par `npm run docs:refile`, qui suit les ancres.
