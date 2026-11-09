# Feature `observability`

> Décisions de conception, écrites le 2026-11-06 en même temps que le code.
> Périmètre : `src/features/observability/`, `src/api/observability.route.ts`,
> `src/api/observability-page.ts`, et les traces ajoutées à `AGENT_RUN`, `SLACK_DEDUP`,
> `MODEL_HEALTH` et `REMINDERS_DISPATCH`.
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

## `features/observability/domain/services/signal-stats.ts`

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

## `features/observability/domain/services/signal-catalogue-service.ts`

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

## `features/observability/domain/services/signal-readings-service.ts`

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
