# Recherche du 2026-11-11 — ce que disent les sources, et ce qu'on en fait

Cette page complète `reports/Ameliorations tous plans.md` (2026-11-09), qui couvrait la performance,
l'observabilité, l'architecture des agents et la conformité. Elle ne les répète pas. Elle traite ce
que ce rapport laissait de côté : la structure du code, la chaîne d'approvisionnement, la CI, les
modèles réellement servis aux clés du projet, les tests et l'outillage.

Statut des affirmations : **[mesuré]** = relevé sur ce projet le 2026-11-11 ; **[source]** = lu dans
une page citée ; **[à vérifier]** = sources secondaires ou discordantes.

## 1. La taille du code : ce que la littérature dit vraiment

- Il n'existe **pas de seuil validé par la recherche**. Les repères courants sont des heuristiques :
  « tient sur un écran » (McConnell), environ 40 lignes par fonction (guide Betty, Teamscale),
  la « règle de 30 » [source : [Teamscale](https://teamscale.com/en/news/blog/the-real-benefits-of-short-methods/),
  [DZone](https://dzone.com/articles/rule-30-–-when-method-class-or)].
- Les mêmes données montrent que le code réel est déjà court : environ la moitié des méthodes font
  cinq lignes ou moins, 1 % dépasse 40 lignes [source : Teamscale].
- Des auteurs sérieux contestent le compteur de lignes comme mesure de qualité : la complexité et la
  cohésion prédisent mieux les défauts que la longueur
  [source : [Tornhill](https://adamtornhill.substack.com/p/how-long-should-a-function-be-and)].

**Ce qu'on en fait.** Les limites retenues ici (20 lignes, 5 fonctions, 100 lignes, 10 fichiers) sont
plus strictes que les usages publiés. C'est un choix du propriétaire, et un choix défendable : une
règle simple, mesurable et sans exception se tient mieux qu'une règle nuancée. Deux garde-fous
évitent qu'elle dégrade le code : la complexité cognitive reste plafonnée à 15 par le lint, et un
découpage se fait par **thème**, jamais pour « faire passer le compteur ».

## 2. Tenir une architecture dans le temps

Trois familles d'outils, complémentaires [source : [Xebia](https://xebia.com/blog/taking-frontend-architecture-serious-with-dependency-cruiser/),
[eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries),
[PkgPulse](https://www.pkgpulse.com/guides/knip-vs-depcheck-2026)] :

| Outil | Ce qu'il tient | État ici |
| --- | --- | --- |
| Règles de couches à l'édition (`eslint-plugin-boundaries`) | Qui importe qui | Couvert par un test maison, plus précis sur la dette nommée |
| Graphe d'imports en CI (`dependency-cruiser`, `madge`) | Cycles, arêtes interdites | **Manque** : trois cycles de types sont passés |
| Code mort (`knip`) | Fichiers, exports, dépendances sans usage | **Manque** : 70 exports morts |

**Proposé** : ajouter `madge --circular` et `knip` à la CI, en mode cliquet comme le reste.

## 3. Chaîne d'approvisionnement

Le fait marquant de 2026 : le ver Shai-Hulud a publié des paquets TanStack **avec une provenance
valide**, en passant par la CI du dépôt (mai 2026). La provenance et la publication de confiance ne
suffisent donc pas seules [source : [DEV](https://dev.to/marco_odev/npm-supply-chain-the-worm-that-walked-in-through-trusted-publishing-4pm8),
[DEV](https://dev.to/trknhr/lessons-from-the-spring-2026-oss-incidents-hardening-npm-pnpm-and-github-actions-against-1jnp)].

Les défenses qui font consensus :

| Défense | Détail | État ici |
| --- | --- | --- |
| Délai de quarantaine | `min-release-age` (en jours), npm ≥ 11.10 | **Impossible aujourd'hui** : npm local 10.9.2 [mesuré] |
| Installation figée | `npm ci` partout | Fait en CI |
| Scripts d'installation coupés | `ignore-scripts=true` | Non posé ; à tester (`better-sqlite3` compile à l'installation) |
| Signatures | `npm audit signatures` | Non lancé |
| Contrôle d'avis en CI | `npm audit --audit-level=high` | **Ajouté par cet audit** |
| Mises à jour suivies | Dependabot ou Renovate, groupées | Absent |

Pour la CI GitHub : jeton en lecture seule par défaut, actions épinglées par SHA (seuls 3,9 % des
dépôts le font entièrement), `zizmor` pour auditer les workflows
[source : [Wiz](https://www.wiz.io/blog/github-actions-security-guide)].

## 4. Les modèles — ce qui est réellement servi aux clés du projet

Relevé par `GET /v1/models` chez chaque fournisseur, le 2026-11-11 [mesuré].

### Groq

| Modèle | Usage possible |
| --- | --- |
| `openai/gpt-oss-120b` | Maillon de tête actuel |
| `openai/gpt-oss-20b` | **Nouveau maillon candidat** : même famille, même format d'outils |
| `qwen/qwen3.8-27b` | À tester (son prédécesseur 3.6 n'appelait pas les outils) |
| `openai/gpt-oss-safeguard-20b` | Classifieur à politique écrite |
| `meta-llama/llama-prompt-guard-2-86m` et `-22m` | Détecteur d'injection, 512 tokens de contexte |

Limites lues dans les en-têtes de `gpt-oss-120b` [mesuré] : **1 000 requêtes par jour, 8 000 tokens
par minute**. Les sources de l'automne 2026 donnent 200 000 tokens par jour pour ce palier, et
non plus 100 000 [à vérifier : [BenchLM](https://benchlm.ai/free-tier/groq),
[Klymentiev](https://klymentiev.com/blog/groq-pricing)].

⚠️ **Le fait qui change le plus de choses : les limites de Groq sont par modèle.** `gpt-oss-20b` a son
propre seau de 8 000 tokens par minute. Le placer en deuxième maillon doublerait la capacité Groq,
sans payer, avant de retomber sur Gemini.

### Gemini

La clé sert `gemini-3.5-flash`, `-3.6-`, `-3.7-`, `-3.8-flash`, les `flash-lite` (3.1 et 3.5),
`gemma-4-31b-it` et `gemma-4-26b-a4b-it` [mesuré].

- Le maillon actuel, `gemini-3.5-flash`, est un alias déprécié. Les modèles « flash » sont plafonnés à
  **20 requêtes par jour** en gratuit — c'est le plafond déjà constaté ici en août
  [source : [imisofts](https://imisofts.com/blog/gemini-api-free-tier-limits/)].
- Les modèles **flash-lite** sont donnés à environ **500 requêtes par jour** [à vérifier : 10 ou 15
  requêtes par minute selon les sources — [scriptbyai](https://www.scriptbyai.com/gemini-api-free-tier-limits/)].
- Rappel du rapport du 9 novembre : le palier gratuit autorise l'entraînement sur les données.

### Mistral

La clé sert maintenant `ministral-14b-2512`, `mistral-small-2603`, `mistral-medium-3.5`,
`mistral-large-4` et `mistral-moderation-2603` [mesuré]. Les limites par modèle sont à relire dans les
en-têtes avant tout changement : en novembre, `medium` et `small` étaient à zéro requête par minute.

### Modèles locaux (« à pull »)

La machine de développement a 11 Go de mémoire, pas de carte graphique, et 3,8 Go de disque libre
[mesuré]. Ollama y est installé avec `qwen3.5:9b`, `qwen3.5:4b`, `qwen3-embedding:0.6b` et
`nomic-embed-text`.

| Besoin | Modèle | Verdict sur cette machine |
| --- | --- | --- |
| Rejouer le jeu d'évaluation sans quota | `qwen3.5:9b` (déjà là) | Utile pour tester le **harnais**, pas pour juger le modèle de production |
| Même famille que la production | `gpt-oss:20b` (13,8 Go) | **Ne tient pas** : ni la mémoire ni le disque |
| Recherche sémantique en français | `qwen3-embedding:0.6b` (déjà là), `bge-m3` | Seulement si l'évaluation montre des échecs de synonymie |
| Appel d'outil sur un jeu fermé | `functiongemma:270m` | Curiosité : un routeur déterministe fait déjà ce travail |

[source : [morphllm](https://www.morphllm.com/ollama-embedding-models),
[localaimaster](https://localaimaster.com/blog/best-ollama-models-tool-calling)]

**Aucun modèle local n'est une solution de production ici** : Vercel n'héberge pas de modèle, et
tout hébergeur tiers est un transfert de données de plus.

### Ce que cela donne, par ordre de rendement

| # | Proposition | Gain attendu | Risque | Validation |
| --- | --- | --- | --- | --- |
| M1 | Chaîne `gpt-oss-120b` → **`gpt-oss-20b`** → Gemini → Mistral | Deuxième seau Groq de 8 000 tokens par minute | Qualité d'appel d'outils du 20b | `npm run eval` (jeu dev) |
| M2 | Maillon Gemini explicite en **flash-lite** | 20 → environ 500 requêtes par jour | Appel d'outils à vérifier | `npm run eval` |
| M3 | Second rideau sur `gpt-oss-20b` | Ne puise plus dans le quota de Marcel | Faible : sortie déjà validée par le code | Test du rideau |
| M4 | Borner la trajectoire : outil imposé au premier pas quand le routage en désigne un, plafond d'étapes | La sonde du 11 novembre passerait de 5 étapes à 2 | Changement de comportement | `npm run eval` + sonde |
| M5 | `llama-prompt-guard-2-86m` en second avis sur l'injection | Détection apprise, seau séparé | Faux positifs en français ; 512 tokens | Corpus à deux colonnes |

Aucune de ces cinq propositions n'est appliquée par cet audit : chacune change le comportement, et le
refactor en cours est structurel. Elles forment le lot suivant.

## 5. Sécurité des agents

OWASP a publié en décembre 2025 son *Top 10 for Agentic Applications 2026* (ASI01 à ASI10). L'idée
directrice est le **moindre pouvoir d'agir** : chaque capacité inutile est de la surface d'attaque
[source : [aigl](https://www.aigl.blog/owasp-top-10-for-agentic-applications-2026/)].

| Risque | Mécanisme déjà présent ici |
| --- | --- |
| ASI01 Détournement du but de l'agent | Entrée encadrée par délimiteur, détecteur d'injection, sortie filtrée |
| ASI02 Mauvais usage d'outil | Schémas sans champ libre, verdicts d'outil, réconciliation fait / narration |
| ASI03 Abus d'identité et de privilège | Droits lus dans le `requestContext`, jamais dans la fenêtre du modèle |
| ASI04 Chaîne d'approvisionnement | **Point faible** : voir §3 et sécurité S1 |
| ASI06 Empoisonnement de la mémoire | Mémoire en texte seul, faits épinglés rendus comme des déclarations |
| ASI09 Exploitation de la confiance | Confirmation « oui / non » avant tout email externe |

Les intitulés ASI02 à ASI10 sont cités de mémoire du document : à recouper avec le PDF avant de les
mettre dans un dossier officiel.

## 6. Tests

- **Tests de mutation** : Stryker prend en charge Vitest 4 depuis sa version 9.4, avec un mode
  incrémental [source : [Stryker](https://stryker-mutator.io/blog/announcing-stryker-js-7/),
  [NCA](https://nevercodealone.de/de/frontend-development/strykerjs-mutation-testing-javascript-typescript-2026)].
  À réserver aux prédicats purs (routage, détresse, réconciliation), en tâche nocturne : une couverture
  de 86 % ne dit pas si les tests **détectent** une faute.
- **Tests par propriétés** (`fast-check`) : adaptés aux analyseurs du dépôt — requête plein texte, nom
  de fichier dérivé d'un titre, rapprochement de noms.

## 7. Outillage

| Sujet | Fait | Décision |
| --- | --- | --- |
| TypeScript 7 (compilateur natif) | Sorti en juillet 2026, sans API de compilateur importable avant la 7.1 [source : [Microsoft](https://devblogs.microsoft.com/typescript/announcing-typescript-7.0/)] | **Rester en 6** : les outils de refactor et deux tests utilisent cette API |
| Mastra | 1.59 installé, 1.79 à 1.82 disponibles ; processeurs d'erreur activés par défaut depuis la 1.73 [source : [notes de version](https://github.com/mastra-ai/mastra/releases/tag/%40mastra/core%401.73.0)] | Monter dans un lot à part, avec évaluation |
| Zod | Mastra accepte Zod 3 et 4 depuis mars 2026 [source : [Mastra](https://mastra.ai/blog/changelog-2026-03-16)] | Migrer avec la montée de Mastra (sécurité S8) |
| CLI Vercel | 55 installée, 65 disponible [mesuré] | `npm i -g vercel@latest` |
| Node local | 22.14 ; des dépendances exigent 22.18 ou plus [mesuré] | Mettre à jour le poste |

## 8. Ordre recommandé après ce refactor

1. **Gestes de console** (rapport du 9 novembre, toujours ouverts) : opt-out Mistral, rétention zéro
   Groq, décision sur Gemini gratuit.
2. **M1 et M2** : deux lignes de configuration de modèle, validées sur le jeu dev. C'est le meilleur
   rapport effort / effet du dossier.
3. **M4** : borner la trajectoire. C'est ce qui rend le quota journalier vivable.
4. **Montée de Mastra et de Zod**, dans un lot dédié.
5. **`knip`, `madge` et la quarantaine npm** en CI.
6. **Tests de mutation** sur le domaine pur.
