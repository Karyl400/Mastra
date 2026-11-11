# Audit du 2026-11-11 — sécurité, architecture, arborescence

Cet audit répond à une demande précise : parcourir tout le projet, relever ce qui ne va pas, chercher
comment faire mieux, puis refactorer sous quatre règles de structure. Il est versionné pour être
présent sur un clone, à la différence des `.md` de la racine.

| Page | Ce qu'elle répond |
| --- | --- |
| [`securite.md`](securite.md) | Ce qui expose le produit, avec la preuve et le remède |
| [`architecture.md`](architecture.md) | Ce qui tient, ce qui penche, ce qui est mort |
| [`arborescence.md`](arborescence.md) | Les quatre règles, la mesure de départ, la cible |
| [`recherche.md`](recherche.md) | Ce que disent les sources en novembre 2026, modèles compris |
| [`journal-refactor.md`](journal-refactor.md) | Ce qui a été fait, lot par lot, avec les compteurs |

## Méthode

Chaque chiffre de ces pages sort d'une commande rejouable. Aucun n'est recopié d'un autre document :
le fil de l'audit du 2026-08-21 (« ce que ce dépôt dérive est juste, ce qu'il recopie a dérivé ») vaut
aussi pour celui-ci.

| Mesure | Commande |
| --- | --- |
| Règles de structure | `npm run structure` (outil écrit pour cet audit, `scripts/structure/`) |
| Vulnérabilités | `npm audit --omit=dev` |
| Cycles d'import | `npx madge --circular --extensions ts src` |
| Code mort | `npx -p knip -p typescript knip` |
| Duplication | `npx jscpd src --min-lines 8 --min-tokens 70` |
| En-têtes servis | `curl -sI https://mastra-71ya.vercel.app/observability` |
| Modèles servis aux clés | `GET /v1/models` chez Groq, Gemini et Mistral (appels gratuits) |

## Les chiffres de départ

| Sujet | Mesure du 2026-11-11 |
| --- | --- |
| `src/` | 410 fichiers, 33 239 lignes, 1 916 fonctions |
| Fichiers de `src/` au-dessus de 100 lignes | **122** (dont 18 au-dessus de 200) |
| Fonctions de `src/` au-dessus de 20 lignes | **350** (dont 53 au-dessus de 60) |
| Fichiers de `src/` portant plus de 5 fonctions | **84** |
| Dossiers de `src/` portant plus de 10 fichiers | **8** (jusqu'à 48 dans `src/shared`) |
| Fichiers de `src/` enfreignant au moins une règle | **235 sur 410** |
| Vulnérabilités des dépendances de production | **23** : 1 critique, 12 hautes, 6 modérées, 4 basses |
| Cycles d'import | 3, tous par `import type` |
| Duplication | 0,42 % (9 clones, 140 lignes) |
| Code mort signalé | 14 fichiers, 70 exports, 84 types exportés |
| Tests | 254 fichiers, 3 394 tests verts ; couverture mesurée à 86 % en août |

## Les dix constats qui comptent

| # | Constat | Gravité | Page |
| --- | --- | --- | --- |
| 1 | 23 vulnérabilités dans les dépendances de production, dont une critique | Haute | sécurité S1 |
| 2 | Une question simple coûte 5 étapes, 11 130 tokens et 22,6 s, et franchit le seau par minute de Groq | Haute | recherche §4 |
| 3 | Aucune `Content-Security-Policy` sur les deux pages qui manipulent un jeton | Moyenne | sécurité S2 |
| 4 | La CI n'a ni contrôle de vulnérabilités, ni permissions minimales, ni actions épinglées | Moyenne | sécurité S3 |
| 5 | 235 fichiers sur 410 enfreignent les quatre règles de structure demandées | Moyenne | arborescence |
| 6 | Le maillon Gemini utilise un alias déprécié plafonné à 20 requêtes par jour, alors qu'un modèle à 500 par jour est servi à la même clé | Moyenne | recherche §4 |
| 7 | `audit_logs` n'a aucune rétention : les traces nominatives s'accumulent sans borne | Moyenne | sécurité S7 |
| 8 | `mastra` (l'outil de build) est déclaré en dépendance de production : il apporte la vulnérabilité critique | Basse | sécurité S5 |
| 9 | `src/shared` est un fourre-tout de 48 fichiers à plat | Basse | architecture A4 |
| 10 | La racine porte 45 Mo de binaires, quatre dossiers d'outils abandonnés et un disque plein à 98 % | Basse | arborescence §5 |

## Ce qui est solide, et qu'il ne faut pas casser

Un audit qui ne liste que des défauts fait croire que tout est à refaire. Ce n'est pas le cas.

- **Les frontières d'accès échouent fermées** : `/api/*` rend 401 sans jeton, le cron 401 sans secret,
  le tableau de bord 503 sans variable. Vérifié en production le 2026-11-11.
- **La signature Slack** est vérifiée en temps constant, avec rejet des horodatages vieux de 5 minutes.
- **Aucune requête SQL n'est construite par concaténation** : tout passe par le gabarit paramétré de
  Drizzle, et la requête plein texte cite et plafonne ses termes.
- **Aucun secret dans l'historique git** sur sept motifs de clés cherchés dans tous les commits.
- **La duplication est de 0,42 %**, et la règle de dépendance entre couches est tenue par un test.
- **3 394 tests** couvrent le comportement : c'est ce qui rend le refactor de structure possible.

## Ordre d'exécution retenu

1. Corriger ce qui expose (sécurité S1 à S5), vérifier, déployer.
2. Poser l'outil de mesure et le cliquet : les quatre règles valent pour tout nouveau code, et la liste
   des écarts existants ne peut que rétrécir.
3. Refactorer `src/` lot par lot, un dossier à la fois, suite verte à chaque commit.
4. Étendre ensuite à `scripts/`, puis décider pour `tests/`.

L'état d'avancement réel est dans [`journal-refactor.md`](journal-refactor.md).
