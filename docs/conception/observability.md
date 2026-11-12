# Feature `observability`

> Décisions de conception, écrites le 2026-11-06 en même temps que le code.
> Périmètre : `src/features/observability/`, `src/shared/observability/`,
> `src/api/observability.route.ts`, `src/api/observability-page.ts`, `src/api/observability-serve.ts`,
> et les traces ajoutées à `AGENT_RUN`, `SHORT_CIRCUIT`, `SLACK_DEDUP`, `MODEL_HEALTH` et
> `REMINDERS_DISPATCH`.
>
> Chaque entrée est ancrée sur la **déclaration** qu'elle précède, jamais sur un numéro de ligne.
> Spec : `docs/superpowers/specs/2026-11-06-observability-design.md`.

---

## Le problème que cette feature résout

`/dashboard` répond à « que se passe-t-il dans l'onboarding ? ». Personne ne répondait à
« **Marcel fonctionne-t-il ?** » sans ouvrir les journaux Vercel, qui repartent à zéro à chaque
déploiement. Or la donnée existait déjà : `AGENT_RUN` porte la durée et les appels d'outils depuis
le 2026-08-25. Il manquait le maillon réellement servi, la décomposition de la durée, et une
lecture qui pose une question par signal au lieu d'empiler des chiffres.

Aucune table n'a été créée : tout est lu dans `audit_logs`. Une table de plus aurait été un DDL à
appliquer à la main sur la Turso de production, avec l'ordre « DDL d'abord, déploiement ensuite ».

---

## `features/observability/domain/services/kit/signal-stats.ts`

**Avant `export function percentile(values: readonly number[], p: number): number | null {`**

Les percentiles sont calculés sur les **événements individuels**, jamais sur des moyennes par jour
ou par agent : une moyenne de moyennes n'est le percentile de rien (leçon 03, §3.4). La méthode
est celle du **rang le plus proche** : la valeur rendue est une durée réellement observée, jamais
une interpolation entre deux exécutions. À une vingtaine de messages par jour, un p95 interpolé
inventerait une latence que personne n'a vécue.

Le `n` est toujours affiché à côté : un p99 sur 12 événements n'est qu'un maximum déguisé.

**Avant `export function judge(`**

`no_data_yet` passe **avant** l'échantillon : une base neuve n'est pas un échantillon trop
petit, c'est une absence. Puis `insufficient_sample` est **gris, jamais vert**. Un signal qui
n'a pas assez d'observations pour conclure ne peut pas rassurer : l'afficher vert serait la faute
même que `/dashboard` refuse avec « une mesure sans source n'affiche pas zéro ».

---

## `features/observability/domain/services/latency/signal-catalogue-service.ts`

**Avant `export const SERVICE_SIGNALS: readonly SignalDefinition[] = [`**

Chaque signal est une **fiche** (leçon 05) : la question à laquelle il répond, son propriétaire,
sa fenêtre, son échantillon minimal, ses seuils **avec leur justification**, et l'action à
mener s'il rougit. Un seuil sans justification est refusé par le test du catalogue.

⚠️ Les seuils sont **provisoires** (spec §11). Ils ont été posés avant d'avoir 14 jours de traces
enrichies ; ils seront relus quand la page aura tourné deux semaines. Deux ont été corrigés
avant même le premier commit : `model_health` (un maillon KO restait « ok ») et
`served_by_mix` (25 % de repli aurait affiché « critique »). La règle « Mistral au-delà de 20 % →
critique » est codée à part, parce que le dernier recours plafonne en **requêtes** et que son
usage dit que les deux premiers maillons sont tombés.

---

## `features/observability/domain/services/latency/signal-readings-service.ts`

**Avant `export const serviceReadings: Readings = (`**

Les lignes `AGENT_RUN` écrites **avant le 2026-11-06** n'ont pas de `servedLink` : la valeur est
`null`, et elles ne comptent **pas** comme « illisibles ». Elles sont illisibles pour la question
du maillon, pas pour celle de la durée. Une ligne dont `details` ne se lit pas du tout est en
revanche gardée comme exécution avec des métriques nulles et comptée dans `unreadableDetails` :
la jeter cacherait une exécution, donc sous-estimerait le taux d'échec.

---

## `features/notification/infrastructure/handlers/event-dedup.ts`

**Avant `function auditDedup(`**

On n'écrit une trace `SLACK_DEDUP` que sur un **doublon écarté** ou une **prise reprise**, jamais
sur le chemin nominal de l'acquittement. C'est la distinction de la leçon 06 entre **tentatives**
et **effets** : Slack peut livrer trois fois le même événement, l'effet doit rester unique, et
c'est l'écart entre les deux qu'il faut voir. Tracer chaque acquittement doublerait les
écritures Turso sur le chemin le plus chaud du produit, pour une information que `AGENT_RUN`
porte déjà.

---

## `api/observability.route.ts`

**Avant `export const observabilitySignalsRoute = registerApiRoute(OBSERVABILITY_SIGNALS_PATH, {`**

Même contrat que `/dashboard/metrics` et pour la même raison : **fail-closed** sur
`DASHBOARD_TOKEN` (503 sans variable, 401 sur un mauvais jeton), et la **page** est publique parce
qu'elle est vide. Le jeton vit en `sessionStorage` et part en `Authorization: Bearer`, jamais en
query string. L'instantané ne porte que des nombres, des états, des noms d'outils et un commit
court : **aucun contenu de message**, verrouillé par un test sur les clés du JSON produit.

---

## `src/shared/observability/turn-recorder.ts`

**Avant `export async function runInTurn<T>(`**

Le contexte d'un tour voyage par un `AsyncLocalStorage`, pas par un paramètre : Mastra construit ses appels hors de notre portée, et traverser trois couches de signatures pour une trace aurait forcé à toucher chaque outil. Hors tour, l'enregistreur est inerte (playground, route HTTP, tests) : il ne lève jamais. L'instantané d'un tour **en échec** est posé sur l'erreur dans une `WeakMap` : le `catch` du handler n'est plus dans le contexte asynchrone, et sans cela l'échec, le cas qu'on veut le plus voir, perdrait ses détails.

---

## `src/shared/observability/link-failure.ts`

**Avant `export function classifyLinkFailure(`**

Le message d'erreur est **lu pour classer, jamais stocké** : il peut citer le prompt ou un extrait de la requête. Seule la catégorie sort. Stocker le message ferait de `audit_logs` une copie du texte des gens.

---

## `src/shared/observability/tool-timing.ts`

**Avant `export function withToolTiming<`**

Enveloppe maison, aux noms de l'OTel GenAI, plutôt que `@mastra/observability` : ce paquet tire zod 4 alors que le dépôt épingle `3.25.76`. `denied` n'est reconnu que sur la `reason` rendue par la frontière (`not_authorized`, `forbidden`, `requester_denied`, vérifiée par `isDenial`) ; un refus qui LÈVE est compté `threw`, pas `denied`.

---

## `src/shared/observability/ungrounded-entities.ts`

**Avant `export function countUngroundedEntities(`**

Aucun nom propre en v1 : trop de faux positifs en français (début de phrase, prénoms de l'annuaire). Une date française est ancrée par sa **forme ISO** du résultat d'outil. C'est un signal de TRI, pas une preuve : il désigne les réponses à relire, il ne condamne rien.

---

## `src/features/observability/domain/services/fact-filtering.ts`

**Avant `export function filterFacts(`**

Le filtre s'applique **côté serveur**, sur les faits, pour que le jugement (seuils, échantillons) ne soit écrit qu'une fois : filtrer dans la page recalculerait des verdicts que seul le serveur sait rendre. La page dit `gemini`, la trace dit `google` : la traduction vit ici et nulle part ailleurs.

---

## `src/features/observability/domain/services/kit/run-derivations.ts`

**Avant `export function misroutes(`**

Un tour **quitté** par l'utilisateur (changement d'agent au message suivant) est marqué comme probable erreur d'aiguillage, mesuré sur les seuls tours dont le suivant est connu. C'est une probabilité, d'où `likely` et `measured` séparés.

---

## `src/features/observability/domain/services/kit/run-costs.ts`

**Avant `export const PRICES_USD_PER_MTOK`**

Équivalents **datés** : ce que coûterait le volume mesuré aux tarifs publics relevés des pages des fournisseurs à la date inscrite à côté de chaque ligne. Ce n'est pas une facture (les paliers gratuits ne facturent rien) : un tarif non daté serait pris pour un fait.

---

## `src/features/observability/domain/services/drift/readings-drift.ts`

**Avant `export const driftReadings`**

La persistance d'une dérive se lit sur les **deux moitiés de la semaine courante** : une dérive présente dans les deux est installée, dans une seule c'est un accident. La taille d'échantillon de chaque côté compte les lignes qui portent la valeur mesurée, pas les lignes tout court : sinon une valeur absente des vieilles lignes passerait pour un échantillon.

---

## `src/features/observability/domain/services/kit/privacy-floor.ts`

**Avant `export const PRIVACY_FLOOR = 3;`**

Sur la détresse, « moins de 3 » : à sept personnes, un compte de 1 ou 2 désigne quelqu'un. Le seuil vit à côté de `disclosable`. Le genre masqué est exclu de **tout** compte publié (valeur de `short_circuit_kinds`, `short_circuit_share`, `saved_tokens`) : un total moins les genres visibles révélerait le masqué par soustraction.

---

## `src/features/observability/domain/services/quality/readings-tools.ts`

**Avant `export const toolReadings: Readings = (`**

`tools_never_called` : les lignes d'avant l'étape 2 ne portent pas les appels d'outils. Le signal est donc `not_measured` sur ces seules lignes, `no_data_yet` s'il n'y a aucun run, jamais « 13 outils jamais appelés » : l'absence de trace n'est pas l'absence d'appel (le code de référence du plan a été écarté pour cela).

---

## `src/features/observability/domain/services/snapshot-facts.ts`

**Avant `export function availableValues(facts: ObservabilityFacts): { agents: string[]; links: string[] } {`**

`available.links` expose des valeurs de **filtre** (`gemini`), pas des valeurs de **fait** (`google`) : chaque valeur proposée par la page est ainsi acceptée par `parseFilters`. Proposer `google` produirait un 400 sur le premier clic.

---

## `src/api/observability-serve.ts`

**Avant `export const FACTS_TTL_MS = 30_000;`**

Un seul jeu de faits sur 14 jours, gardé 30 s par instance : tous les filtres se calculent dessus, donc un changement de filtre ne relit pas Turso. Une valeur de filtre inconnue rend **400**, jamais un repli silencieux sur « tout » : un écran qui ignore le filtre demandé ment sur ce qu'il montre.

---

## `src/api/observability-tabs.script.ts`

**Avant `export const OBSERVABILITY_TABS = String.raw``**

Les signaux à `thresholds === null` sont des signaux de **contexte** : exclus des alertes de l'aperçu et des pastilles d'onglet, nommés sur une ligne neutre « risque connu ». Sans cela `residual_risk`, en `warn` en permanence, interdirait d'atteindre « Rien à signaler ». L'onglet et les filtres vivent dans le **fragment d'URL**, jamais le jeton (un fragment ne part pas au serveur mais finit dans l'historique et les liens partagés). Un fragment mal formé retombe sur les défauts.
