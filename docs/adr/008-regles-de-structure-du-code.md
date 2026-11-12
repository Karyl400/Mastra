# ADR-008 : Quatre règles de structure, tenues par un cliquet

## Statut

Accepté — 2026-11-12

## Contexte

Le 2026-11-11, le propriétaire a demandé que le projet respecte quatre limites de taille :

- **100 lignes** au plus par fichier ;
- **5 fonctions** au plus par fichier ;
- **20 lignes** au plus par fonction ;
- **10 fichiers** au plus par sous-dossier.

Mesuré ce jour-là, `src/` en est loin : 235 fichiers sur 410 enfreignent au moins une règle, 350
fonctions dépassent 20 lignes, et `src/shared` porte 48 fichiers à plat. Le détail est dans
`docs/audit-2026-11-11/arborescence.md`.

Le dépôt avait déjà deux repères de taille : un test interdisant les fonctions de plus de 100 lignes
(`function-length.test.ts`), et une convention non mesurée de 200 lignes par fichier. La convention,
que rien ne recalculait, était dépassée par 18 fichiers.

## Ce qui rend la décision délicate

Une limite stricte posée sur un dépôt qui ne la respecte pas a deux issues courantes, toutes deux
mauvaises : un grand refactor d'un bloc, dont une régression est impossible à localiser ; ou une règle
désactivée « provisoirement » sur la moitié des fichiers, qui ne revient jamais.

La littérature ne tranche pas le chiffre : il n'existe pas de seuil validé par la recherche, seulement
des heuristiques autour de 30 à 40 lignes par fonction (`docs/audit-2026-11-11/recherche.md`, §1). Le
choix d'une limite plus stricte appartient au propriétaire. Ce que cet ADR fixe, c'est la **définition
exacte** de chaque règle et la **manière de la tenir**.

## Décision

### 1. Les définitions

| Règle | Limite | Ce qui est compté |
| --- | --- | --- |
| R1 | 100 | Lignes physiques du fichier, lignes blanches comprises |
| R2 | 5 | Fonctions **nommées** du fichier : déclarations, méthodes (constructeur et accesseurs compris), constantes ou propriétés dont la valeur est une fonction, à tout niveau d'imbrication |
| R3 | 20 | Lignes de **toute** fonction qui a un corps, anonyme comprise, de sa signature à son accolade fermante |
| R4 | 10 | Fichiers posés directement dans un dossier ; les sous-dossiers ne comptent pas |

Un rappel anonyme passé en argument (`items.map((x) => …)`) ne compte pas dans R2, mais il est soumis
à R3. Une table de données n'est pas une fonction, mais son fichier est soumis à R1.

### 2. Le périmètre

`src/` et `scripts/` sont tenus. `tests/` est mesuré mais n'est pas tenu : 739 de ses « fonctions
longues » sont des blocs `describe` et `it`, et les découper n'améliore pas un test. La question
reste ouverte pour R1 et R4 dans `tests/`.

### 3. Le cliquet

- `scripts/structure/` mesure les quatre règles avec l'analyseur de TypeScript.
- `scripts/structure/baseline.json` est la liste des écarts connus au jour de la décision.
- `tests/unit/quality/structure-rules.test.ts` échoue si un écart **apparaît**, si un écart
  **grandit**, ou si un écart **résorbé** figure encore dans la liste.
- `npm run structure -- --write` réécrit la liste, et refuse de l'écrire si un écart s'est aggravé.
- Le lint applique R1 et R3 à tout fichier absent de la liste, pour que l'écart se voie à l'édition.

La liste ne peut donc que rétrécir, et un fichier sorti de la liste n'y retourne pas.

### 4. La manière de découper

Le refactor est **structurel** : aucun comportement ne change. Les trois gestes (extraire une
fonction, déplacer des déclarations, déplacer un fichier) sont effectués par le service de langage de
TypeScript, celui d'un éditeur, piloté par `scripts/refactor/`. Les imports sont réécrits par le
compilateur ; les titres de `docs/conception` sont recalés dans le même commit.

Un dossier trop plein se range par **thème métier**. Un fichier découpé garde son nom, et ses
morceaux prennent un suffixe qui dit leur rôle. Aucun fichier `index.ts` de ré-export n'est créé :
une arête d'import doit rester visible.

## Options écartées

- **Tout refactorer d'un bloc avant de poser la règle.** Des semaines sans garde, pendant lesquelles
  le code nouveau continuerait d'enfreindre la règle.
- **Poser les règles au lint seul, avec des exceptions par fichier.** Le lint n'a pas de règle pour R2
  ni pour R4, et une exception par commentaire rentre dans `src/`, où les commentaires sont interdits.
- **Compter les lignes « utiles » (sans blancs).** Deux mesures possibles pour le même fichier, donc
  une discussion à chaque revue. `wc -l` ne se discute pas.
- **Exempter les tables de données et les pages HTML.** Une exemption par nature de fichier se
  discute aussi ; un catalogue se découpe très bien par thème.

## Conséquences

Positives :

- Les quatre règles valent dès aujourd'hui pour tout code nouveau.
- L'avancement du refactor se lit dans un fichier, et non dans un rapport qui se périme.
- Un fichier court se relit en entier ; c'est aussi ce qui rend les modifications d'un agent fiables.

Négatives, et assumées :

- **Plus de fichiers** : `src/` passera d'environ 410 à plus de 700 fichiers, sur plus de niveaux.
- **Plus d'indirection** : une fonction de 60 lignes devient un chef d'orchestre et trois aides. Le
  nommage de ces aides porte désormais ce que portait la lecture linéaire.
- **Une classe ne peut plus porter plus de cinq méthodes.** Un dépôt à huit méthodes se construit en
  couches (lecture, puis écriture), ou son port se scinde.
- **Toucher un fichier de la liste oblige à ne pas l'allonger.** C'est voulu, et cela peut gêner un
  correctif urgent : dans ce cas on extrait d'abord, on corrige ensuite.

La complexité cognitive reste plafonnée à 15 par le lint : une règle de taille ne doit pas devenir une
raison de hacher une fonction simple en morceaux qui ne veulent rien dire.
