# ADR-012 : Limites de structure portées à 150 / 5 / 30 / 15

## Statut

Accepté — 2026-12-23. Remplace les chiffres de l'ADR-008 ; ses définitions et son cliquet restent en vigueur.

## Contexte

Le propriétaire demande 30 lignes par fonction, 5 fonctions par fichier et 15 fichiers par sous-dossier, puis tranche le 2026-12-23 : 150 lignes par fichier. Le plafond de 100 lignes était incompatible avec 5 fonctions de 30 lignes.

## Décision

| Règle | ADR-008 | Désormais |
| --- | --- | --- |
| Lignes par fichier | 100 | **150** |
| Fonctions par fichier | 5 | 5 |
| Lignes par fonction | 20 | **30** |
| Fichiers de code par sous-dossier | 10 | **15** |

Seuls les fichiers de code comptent (`CODE_FILE`) : les pages `code.md` et `explication.md` posées dans les sous-dossiers de `src/` ne comptent pas.

## Conséquences

- Les dettes mesurées dans `scripts/structure/baseline.json` ne peuvent que diminuer : la base est réécrite par `report.mts --write`, qui refuse tout recul.
- Un fichier déjà conforme à l'ancienne règle le reste ; la marge gagnée ne sert pas à regrossir des fichiers édités (net-zéro).
