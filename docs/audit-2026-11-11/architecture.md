# Architecture — constats du 2026-11-11

L'architecture par feature (`domain` / `application` / `infrastructure`) est saine et tenue par un
test. Les défauts relevés ici sont des défauts de **rangement** et de **taille**, pas de conception.

| # | Constat | Gravité | Remède |
| --- | --- | --- | --- |
| A1 | Trois cycles d'import, tous par `import type` | Basse | Sortir les types partagés dans un module à part |
| A2 | Quatre arêtes infrastructure → infrastructure entre features | Basse | Dette déjà nommée, liste qui ne peut que rétrécir |
| A3 | 14 fichiers, 70 exports et 84 types exportés sans usage | Basse | Retirer l'`export` ou le fichier, lot par lot |
| A4 | `src/shared` : 48 fichiers à plat, neuf thèmes mêlés | Moyenne | Sous-dossiers par thème (voir arborescence) |
| A5 | `handlers/` : 40 fichiers, 60 fonctions longues | Moyenne | Sous-dossiers par responsabilité |
| A6 | 62 lectures de `process.env` réparties sur 33 variables | Basse | Assumé ; un inventaire testé existe |
| A7 | Les pages HTML sont des chaînes de JavaScript ES5 dans du TypeScript | Basse | Assumé tant qu'il n'y a pas de front |
| A8 | Une question simple déclenche quatre outils | Haute | Voir recherche §4 : c'est un défaut de trajectoire |

## A1 — Trois cycles, tous de types

`npx madge --circular --extensions ts src` :

1. `handlers/conversation-memory.ts` → `handler-internals.ts` → `interview-journey.ts`
2. `handlers/handler-internals.ts` → `interview-journey.ts`
3. `knowledge/application/tools/expertise-sources.ts` → `find-expertise.ts`

Dans les trois cas, un des deux sens est un `import type`. Rien ne casse à l'exécution. Mais un cycle
de types dit que deux fichiers se décrivent l'un l'autre : le type partagé n'est rangé chez aucun des
deux. Le remède est le même partout — un fichier de types que les deux importent.

## A2 — La dette nommée tient

`tests/unit/quality/architecture.test.ts` porte quatre arêtes infrastructure → infrastructure, toutes
dans le constructeur par défaut du handler Slack. Le test fait rougir toute entrée dont l'arête a
disparu. Rien à ajouter : la dette est connue, bornée, et ne peut que rétrécir.

## A3 — Code mort

`npx -p knip -p typescript knip` signale :

- **14 fichiers sans importateur**, dont 12 sont des scripts lancés à la main (sondes, purge) : faux
  positifs attendus. Restent `tests/setup.ts` et `scripts/slack-event-mock.js` à vérifier.
- **70 exports et 84 types exportés** que personne n'importe. La plupart sont des constantes exportées
  « pour les tests » qui ne sont plus testées. Chaque `export` inutile élargit la surface publique d'un
  module et empêche le compilateur de signaler le code réellement mort.
- **`@noble/hashes`** : déclaré, jamais importé.

Le retrait se fait dans le lot de refactor du dossier concerné, jamais d'un bloc : un export « mort »
peut être lu par un script lancé une fois par an.

## A4 — `src/shared` est un fourre-tout

48 fichiers à plat. Neuf thèmes s'y lisent : détresse, journalisation, intentions reconnues sans
modèle, contexte Slack, identité et capacités des agents, outils, dates, texte, et un socle (erreurs,
types). Un nouvel arrivant ne peut pas deviner où ranger un fichier, donc il le pose à la racine du
dossier : c'est comme cela qu'on arrive à 48.

Le constat de cohésion de `CLAUDE.md` reste vrai : 833 lignes de prédicats n'y ont qu'un seul
consommateur. Les ranger par thème rend ce fait visible.

## A5 — `handlers/` après la découpe d'août

La découpe du handler de 3 600 lignes en 40 fichiers a réglé la taille du fichier, pas celle du
dossier ni celle des fonctions. `agent-pipeline.ts` fait encore 324 lignes, et le dossier concentre 60
des 350 fonctions longues du dépôt. C'est le lot le plus délicat : il porte la sécurité, la
déduplication et le rationnement.

## A6 — Lecture de l'environnement

62 lectures de `process.env`, 33 variables, aucun module central. C'est un choix (le module central a
été supprimé en août parce qu'il n'était jamais appelé). Deux garde-fous le rendent tenable :
`env-example-completeness.test.ts` et `startup-env-check.ts`. Ne pas y toucher sans raison.

## A7 — Pages servies par le serveur

`/dashboard` et `/observability` sont des chaînes HTML, CSS et JavaScript ES5 assemblées en
TypeScript. Cela évite un outil de build de plus et garde la page sans dépendance. Le prix : ni
typage, ni lint, ni test unitaire direct de ce JavaScript (un test l'exécute sous `node:vm`).
Tant que le produit n'a pas d'autre écran, c'est le bon compromis.

## A8 — La trajectoire d'un tour

La sonde de production du 2026-11-11 (« qui s'occupe du backend ? ») a produit :
`searchKnowledge`, `searchKnowledge`, `findExpertise`, `listChannels` — cinq étapes, 11 130 tokens
d'entrée, 22,6 secondes, et un 429 de Groq en cours de route. Un seul appel à `findExpertise`
suffisait, et le palier de routage l'avait désigné (`requiredTool: findExpertise`).

Ce n'est pas un défaut de structure du code, mais c'est le défaut d'architecture qui coûte le plus
cher aujourd'hui : à ce prix, le quota journalier tient 18 questions. Les remèdes sont dans
[`recherche.md`](recherche.md), §4.

## Ce qui tient

| Propriété | Preuve |
| --- | --- |
| `domain` n'importe aucun framework | `architecture.test.ts`, vert |
| `shared` n'importe aucune feature | même test, étendu en août |
| Le câblage agent → outils est déclaré une fois | `agent-wiring-is-derived.test.ts` |
| Les garde-fous HTTP sont montés | `guards-are-mounted.test.ts` |
| Le *pourquoi* suit le code | deux tests d'ancrage sur `docs/conception` |
| Duplication | 0,42 % |
