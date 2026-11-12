# Arborescence — les quatre règles, la mesure, la cible

## 1. Les quatre règles

Demandées le 2026-11-11, et fixées par l'[ADR-008](../adr/008-regles-de-structure-du-code.md) :

| Règle | Limite | Définition exacte |
| --- | --- | --- |
| R1 | **100 lignes** par fichier | Lignes physiques du fichier, blanches comprises |
| R2 | **5 fonctions** par fichier | Fonctions **nommées** : déclarations, méthodes (constructeur et accesseurs compris), constantes ou propriétés dont la valeur est une fonction. Les rappels anonymes passés en argument ne comptent pas |
| R3 | **20 lignes** par fonction | Toute fonction qui a un corps, anonyme comprise, de la ligne de sa signature à celle de son accolade fermante |
| R4 | **10 fichiers** par dossier | Fichiers posés directement dans le dossier, sous-dossiers non comptés |

Deux précisions qui évitent de discuter chaque cas :

- **R2 et R3 se tiennent** : 5 fonctions de 20 lignes font 100 lignes. Un fichier qui respecte R1 et
  R3 ne peut dépasser R2 qu'avec beaucoup de fonctions minuscules, ce qui est aussi un signal.
- **Les tables de données comptent** : un catalogue de 230 lignes n'est pas une fonction, mais c'est
  un fichier. Il se découpe par thème.

## 2. La mesure de départ

`npm run structure`, le 2026-11-11, avant tout refactor :

| Arbre | Fichiers | R1 > 100 lignes | R2 > 5 fonctions | R3 fonctions > 20 lignes | R4 dossiers > 10 fichiers |
| --- | --- | --- | --- | --- | --- |
| `src/` | 410 | 122 | 84 | 350 | 8 |
| `scripts/` | 33 | 28 | 12 | 67 | 1 (50 fichiers à plat) |
| `tests/` | 264 | 170 | 44 | 739 | 12 |

**235 fichiers de `src/` sur 410** enfreignent au moins une règle.

Répartition des 350 fonctions longues de `src/` :

| Longueur | 21–25 | 26–30 | 31–40 | 41–60 | 61–100 |
| --- | --- | --- | --- | --- | --- |
| Fonctions | 84 | 67 | 73 | 73 | 53 |

Les huit dossiers de `src/` au-dessus de 10 fichiers :

| Dossier | Fichiers |
| --- | --- |
| `src/shared` | 48 |
| `src/features/notification/infrastructure/handlers` | 40 |
| `src/shared/security` | 27 |
| `src/features/observability/domain/services` | 27 |
| `src/api` | 24 |
| `src/infrastructure/database` | 20 |
| `src/features/knowledge/application/tools` | 13 |
| `src/features/notification/domain/services` | 12 |

## 3. Périmètre et ordre

1. **`src/` d'abord** : c'est le produit.
2. **`scripts/` ensuite** : 12 de ces fichiers écrivent en production. Les chemins de scripts sont
   cités par `package.json` et par la documentation ; ils bougent ensemble.
3. **`tests/` en dernier, et sur décision** : 739 « fonctions longues » y sont des blocs `describe`
   et `it`. Appliquer R3 à un bloc `describe` n'améliore pas un test. R1 et R4 s'y appliquent sans
   difficulté ; R2 et R3 y demandent un choix du propriétaire.

## 4. Comment une règle est tenue

Une règle qu'aucun contrôle ne recalcule finit fausse : c'est la leçon de ce dépôt. Les quatre règles
sont donc mesurées par un outil (`scripts/structure/`), et tenues par un test
(`tests/unit/quality/structure-rules.test.ts`) qui lit une **liste d'écarts connus** :

- un fichier qui n'est **pas** dans la liste et qui enfreint une règle fait échouer le test ;
- un fichier de la liste dont l'écart **grandit** fait échouer le test ;
- un fichier de la liste qui **respecte** désormais les règles fait échouer le test tant qu'on ne l'a
  pas retiré de la liste.

La liste ne peut donc que rétrécir. C'est la forme déjà employée pour la dette d'architecture.

## 5. Comment un fichier est découpé

Le refactor est **structurel** : aucun comportement ne change, et un test ne change que par son
chemin d'import. Trois gestes, effectués par TypeScript et non par réécriture à la main :

| Écart | Geste | Moteur | Opération du plan |
| --- | --- | --- | --- |
| Fonction trop longue | Extraire un bloc en fonction nommée | service de langage, « Extract Symbol » | `{"op":"extract", …}` |
| Fichier trop long ou trop de fonctions | Déplacer des déclarations vers un fichier voisin | service de langage, « Move to file » | `{"op":"move", …}` |
| Dossier trop plein | Déplacer des fichiers dans un sous-dossier | analyseur d'imports et résolution de modules de TypeScript, un seul passage ([ADR-009](../adr/009-deplacement-de-fichiers-hors-du-service-de-langage.md)) | `{"op":"rename", …}` |

Le déplacement de fichiers a quitté le service de langage le 2026-11-12 : environ trois minutes par
fichier sur ce dépôt, contre une demi-seconde pour un lot entier, et un résultat identique à l'octet
près sur les cinq fichiers comparés. Il réécrit aussi les chemins de `vi.mock`, que le compilateur
ignore et dont la péremption ne fait échouer aucun test.

Quand un découpage réécrit le code à la main (une fonction par signal, un calcul rapatrié dans la
fonction qui l'emploie), l'équivalence se prouve par un banc qui compare l'ancienne et la nouvelle
version sur les mêmes entrées — pour `/observability`, 3 240 instantanés comparés à l'octet près.

Les trois gestes passent par une seule commande, `npm run refactor -- <plan.json>`, qui lit une
liste d'opérations JSON, les exécute dans l'ordre, puis formate les fichiers touchés avec Prettier.
Forme d'un plan :

```json
[
  { "op": "extract", "file": "src/x.ts", "lines": [20, 30], "name": "timedExecute" },
  { "op": "move", "file": "src/x.ts", "to": "src/x-part.ts", "symbols": ["isDenial"] },
  { "op": "rename", "from": "src/a.ts", "to": "src/dir/a.ts" }
]
```

Deux contraintes de l'outil, apprises au premier lot :

- les numéros de ligne désignent l'état **courant** du fichier : plusieurs extractions dans un même
  fichier se listent **du bas vers le haut** ;
- un bloc contenant un `return` conditionnel est refusé par TypeScript ; on extrait alors
  l'expression de fonction entière (ancres `start` / `end`), ce qui produit une fabrique.

Les imports de `src/`, `tests/` et `scripts/` sont réécrits par le compilateur. Les titres de
`docs/conception` sont recalés par `npm run docs:refile`, dans le même commit.

Règles de nommage retenues :

- un fichier découpé garde son nom ; ses morceaux prennent un suffixe qui dit leur rôle
  (`send-notification.ts`, `send-notification-schema.ts`, `send-notification-delivery.ts`) ;
- un dossier trop plein se range par **thème métier**, jamais par type technique
  (`shared/distress/`, pas `shared/helpers/`) ;
- aucun fichier `index.ts` de ré-export : une arête d'import doit rester visible.

## 6. La racine du dépôt

| Constat | Mesure | Remède |
| --- | --- | --- |
| Binaire `ngrok` et son archive | 45 Mo, ignorés par git | Supprimer : l'endpoint est servi par Vercel |
| `venv/`, `.netlify/`, `.history/` | Dossiers d'outils sans usage dans ce projet | Supprimer |
| `lint_output.txt`, `conversation_summary.md` | Sorties ponctuelles | Supprimer |
| 22 fichiers `.md` de travail | Ignorés par git, donc sans sauvegarde | Voir ci-dessous |
| Quatre `lecon_*.html`, `reports/`, `research_notes/` | Non suivis | Décider : versionner sous `docs/` ou ignorer |
| Disque | 98 % plein, 3,8 Go libres | Libérer avant le prochain build |

⚠️ **Les `.md` de la racine sont la mémoire du projet et n'existent nulle part ailleurs.** Le
2026-11-09, un `git reset --hard` en a effacé cinq ; ils ont été restaurés depuis les sources d'un
déploiement Vercel. Une mémoire sans sauvegarde est un risque plus grand que tous les constats de
structure de cette page. Deux options : les versionner dans un dépôt privé séparé, ou lever l'exclusion
`/*.md` pour `CLAUDE.md`, `CHANGELOG.md` et `TODO.md`. C'est une décision du propriétaire.

Aucune suppression n'a été faite à la racine pendant cet audit : ce sont des fichiers personnels.
