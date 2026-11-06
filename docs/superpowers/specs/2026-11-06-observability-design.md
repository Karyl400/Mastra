# Observabilité de Marcel — design

> Date : 2026-11-06 · Statut : validé en conversation, en attente de relecture
> Sources : leçons 01 (fuite de données), 03 (latence, débit, batching), 05 (surveillance des modèles
> en production), 06 (idempotence) ; recherches du 2026-11-06 (conventions OpenTelemetry GenAI,
> évaluation par juges binaires) — voir `presentation.md` §6.

## 1. But

Une page `/observability` qui répond, pour chaque couche de la leçon 05, à la question : *Marcel
fonctionne-t-il, et sinon, qui doit faire quoi ?* Elle complète `/dashboard` (métier : onboarding,
engagement) par la vue technique : service, comportement du modèle, santé et qualité, idempotence.

**Règle structurante (leçon 05 §5)** : chaque signal porte une question, un propriétaire, une
fréquence, un seuil justifié et une action. Un signal sans action n'entre pas dans le catalogue.

**Hors périmètre** : alertes poussées (Slack, email). La page est en affichage seul ; l'action est
écrite sur la carte. Décision du 2026-11-06, à revoir si la page n'est pas consultée.

## 2. Décisions prises

| Question | Décision | Alternative écartée et raison |
|---|---|---|
| Où vit la page | `/observability` dans l'app déployée, même modèle que `/dashboard` | onglet de `/dashboard` (mélange métier et technique) ; page locale (pas de direct) |
| Où vivent les données | **`audit_logs`, table existante** : champs ajoutés dans `details`, nouvelles valeurs d'`action` | table de spans OpenTelemetry (DDL de production, une écriture par étape pour ≈ 20 messages/jour) ; service externe type Langfuse (les DM partiraient chez un tiers, contraire à la garantie du 2026-11-06) |
| Alertes | affichage seul, action écrite sur la carte | DM quotidien au manager (risque de fatigue d'alerte avant calibration des seuils) |
| Livraison | trois étapes, chacune déployée et vérifiée avant la suivante | tout d'un coup |

**Constat qui a orienté le design** : `audit_logs` porte déjà, pour chaque exécution d'agent
(`action = 'AGENT_RUN'`), `durationMs`, `toolCalls`, `actedOn`, `steps`, `inputTokens`,
`unsupportedClaim`, `deliveryPromise`, `truncated`, `redacted` ; les refus de débit sont déjà audités
(`RATE_LIMITED`). Une partie de ce que `CLAUDE.md` dit « jeté » ne l'est plus.

## 3. Modèle d'un signal

```ts
interface SignalDefinition {
  id: string;
  layer: 'service' | 'freshness' | 'behaviour' | 'health' | 'quality' | 'idempotence';
  question: string;           // ce que le signal permet de savoir
  owner: 'manager' | 'developer';
  frequency: 'per_message' | 'daily' | 'per_run';
  window: '24h' | '7d' | '14d';
  minSample: number;          // en dessous : insufficient_sample
  thresholds: { warn?: number; critical?: number; direction: 'above' | 'below'; justification: string } | null;
  persistence: number;        // fenêtres consécutives requises (1 = immédiat)
  action: string;             // « si rouge : … »
  source: { from: string[] } | { notMeasured: string };
}

type SignalState = 'ok' | 'warn' | 'critical' | 'insufficient_sample' | 'no_data_yet' | 'not_measured';
```

- `insufficient_sample` est **gris**, jamais vert : un p95 sur 4 messages ne rassure pas.
- `no_data_yet` (rien encore) et `not_measured` (aucune source) restent distincts, comme au tableau
  de bord.
- Les percentiles sont calculés **sur les événements individuels** (leçon 03 §3.4), jamais sur des
  moyennes par jour.
- Les pannes franches (modèle mort, cron absent) ont `persistence = 1` ; les signaux de dérive
  (étape 2) exigent 2 fenêtres consécutives (leçon 05 §6.4).

## 4. Étape 1 — service, fraîcheur, santé, idempotence

### 4.1 Écritures ajoutées

| Où | Écriture | Volume |
|---|---|---|
| `agent-run-audit.ts` (`describeAgentRun`) | `details` gagne `servedBy` (identifiant du modèle qui a répondu, ou `null`), `outputTokens`, `queueMs` (horodatage Slack de l'événement → début du traitement), `firstSignalMs` (→ marqueur « je regarde ça » posté), `modelMs`, `postMs` | aucune ligne de plus |
| `event-dedup.ts` | nouvelle action `SLACK_DEDUP` : `outcome` ∈ `duplicate_local`, `duplicate_shared`, `reclaimed`, plus `retryNum` | uniquement sur ces cas, rares |
| `reminders-dispatch.route.ts` | `MODEL_HEALTH` : par maillon `{ id, ok, ms, error? }` (erreur tronquée à 200 caractères) | 1 par jour |
| idem | `REMINDERS_DISPATCH` : échus, remis, rendus, échoués, repris après abandon | 1 par jour |
| `/observability/signals` (lecture) | commit et date du déploiement depuis `VERCEL_GIT_COMMIT_SHA` / horodatage de build ; absents → `not_measured` | aucune écriture |

**À vérifier en premier** (test réel contre un maillon) : que l'identifiant du modèle servi est lisible
dans la réponse de `agent.generate`. Sinon `servedBy = null`, compté comme signal de qualité de
données, jamais deviné.

`AUDIT_ACTIONS` gagne `slackDedup`, `modelHealth`, `remindersDispatch`.

### 4.2 Signaux

| Id | Couche | Question | Seuils (attention / critique) et justification | Action |
|---|---|---|---|---|
| `latency_e2e` | service | Combien de temps attend-on une réponse ? p50/p95/p99 + histogramme | p95 > 15 s / > 25 s — mesuré : 2 à 17 s nominal, 21 s avec back-off du dernier recours | regarder `servedBy` et `steps` des runs lents |
| `latency_breakdown` | service | Où passe ce temps ? attente / premier signe / modèle / publication | aucun seuil, diagnostic | — |
| `first_signal` | service | Combien de temps avant un premier signe visible ? | p95 > 3 s / > 6 s — au-delà, le bot paraît muet (constat du 2026-08-11 qui a motivé le marqueur) | vérifier le portier d'ACK et le démarrage à froid |
| `run_failure_rate` | service | Quelle part des exécutions échoue ? | > 5 % / > 15 % sur 7 j, n ≥ 20 | lire les journaux du run, distinguer quota et bug |
| `throughput` | service | Combien de messages servis par jour ? | aucun seuil, contexte | — |
| `served_by_mix` | service | Quel modèle répond ? | repli > 30 % / Mistral > 20 % sur 7 j | sonder Groq (modèle retiré ? quota ?) |
| `saturation` | service | Combien de refus de rafale ou de quota ? | > 5 / jour / > 20 / jour | relever le plafond ou passer en palier payant |
| `served_by_unknown` | service | Part des runs sans `servedBy` | > 10 % | instrumentation cassée |
| `last_slack_event` | fraîcheur | Slack nous parle-t-il encore ? | > 48 h / > 7 j — 7 personnes, trafic faible | vérifier abonnements et installation |
| `last_cron` | fraîcheur | Le cron a-t-il tourné ? | > 26 h / > 50 h — une exécution par jour, à ±59 min | vérifier `vercel.json` et `CRON_SECRET` |
| `deployment_age` | fraîcheur | Quel commit tourne, depuis quand ? | aucun seuil à l'étape 1 (l'écart au dépôt vient à l'étape 3) | — |
| `model_health` | santé | Les trois maillons appellent-ils un outil ? | un maillon KO / deux maillons KO | changer de modèle ou de clé (cf. 2026-11-05) |
| `slack_retries_vs_duplicates` | idempotence | Combien de rejeux Slack, combien écartés ? | aucun seuil, ratio affiché | si un doublon passe : relire `event-dedup.ts` |
| `reclaimed_claims` | idempotence | Combien d'événements repris après abandon ? | > 0 / > 3 sur 7 j | une instance a été tuée en vol |
| `reminders` | idempotence | Rappels pris / remis / rendus / bloqués > 6 h | bloqué > 6 h = critique (`STRANDED_CLAIM_MS`) | relancer le cron, lire le statut en base |
| `residual_risk` | idempotence | Quels effets peuvent encore se répéter ? | texte fixe : les 5 outils dont l'anti-doublon vit en mémoire | plan P2-3 (`tool_run_keys`) |

### 4.3 Page

- **Bandeau** : nombre de signaux par état, dernier événement Slack, dernier cron, commit déployé.
- **Sections** par couche ; **carte** = valeur, n, couleur, courbe 14 jours, dépliant avec la fiche
  complète (question, propriétaire, fréquence, seuil et justification, action, source).
- **Latence** : histogramme et barres empilées de la décomposition.
- **Mention fixe** : « N exécutions tracées » — l'audit est « tire et oublie », une trace peut manquer.
- Accès : coquille publique vide ; données sur `/observability/signals` derrière
  `DASHBOARD_TOKEN` (503 si absent, 401 si faux), jeton gardé en `sessionStorage` comme au tableau de
  bord.

## 5. Étape 2 — comportement, dérive, segments

- **Comportement (leçon 05, couche prédictions)** : répartition par agent, outils par tour, étapes,
  réponses tronquées, **abstentions** (refus, réponses sans modèle), fausses annonces démenties,
  emails corrigés par le contrôle factuel (`factCheck` ajouté à `AGENT_RUN`).
- **Proxies distincts des vrais labels (leçon 05 §7)** : démentis, corrections factuelles, question
  reposée dans les 10 min. Affichés comme proxies.
- **Dérive** : semaine en cours contre semaine précédente sur la répartition par agent
  (Jensen-Shannon) et la distribution des latences (KS) ; taille d'effet affichée, pas de p-value
  seule ; échantillon minimal ; persistance 2 fenêtres.
- **Segments** : agent, DM/canal, manager/non, `servedBy`.
- **Batcher du second rideau (leçon 03 §4)** : action `CURTAIN_BATCH` — taille du lot, âge du plus
  vieux message (le `max_wait` réel), origine (fil ou balayage du cron).

## 6. Étape 3 — évaluation et intégrité

- `npm run eval` écrit `EVAL_RUN` dans Turso : jeu, empreinte, réussis/échoués/infra, p50/p95,
  identifiants des cas échoués, **commit local** et déploiement testé.
- **Intégrité du holdout (leçon 01)** : empreinte, nombre de consultations, écart dev/holdout,
  cas consommés, date du dernier renouvellement. Aucune phrase du holdout n'est stockée.
- **Décalage évaluation / production** : déploiement testé par la dernière évaluation contre
  déploiement courant ; écart entre le commit local de la dernière exécution et le commit déployé.

## 7. Sécurité et vie privée

- Aucun texte de message, prompt, adresse, nom ou identifiant Slack de personne dans les nouvelles
  écritures ni dans l'instantané : identifiants d'agent et d'outil, comptes, durées.
- Un test parcourt l'instantané JSON et échoue sur toute clé de contenu (`text`, `content`, `body`,
  `email`, `user`…).
- Aucune écriture nouvelle sur le chemin nominal de l'acquittement ; seuls les doublons, rares.

## 8. Erreurs

- Une requête de lecture en échec ne tue que ses propres signaux (même mécanisme que
  `dashboard-fact-queries.ts`).
- Une écriture d'audit en échec perd la trace, jamais la réponse.
- `details` illisible : la ligne est ignorée et comptée dans « traces illisibles ».

## 9. Tests

- Catalogue : chaque signal a question, propriétaire, fenêtre, échantillon minimal, action ; tout
  seuil a une justification ; aucun signal sans source n'affiche de valeur.
- Statistiques pures : percentiles sur événements, histogramme, `insufficient_sample`, persistance.
- Lecteur : contre une vraie base libsql, avec lignes `AGENT_RUN` anciennes (sans les nouveaux
  champs) et nouvelles.
- Écritures : `describeAgentRun` porte les nouveaux champs ; `SLACK_DEDUP` écrit sur doublon et
  reprise seulement ; le cron écrit `MODEL_HEALTH` et `REMINDERS_DISPATCH`.
- Route : 503 / 401 / 200 ; la coquille ne contient aucun chiffre.
- Vie privée : instantané sans clé de contenu.
- Gardes existantes : fonctions ≤ 100 lignes, fichiers ≤ 200 lignes, ancres de
  `docs/conception/observability.md`, aucun commentaire dans `src/`.

## 10. Livraison et vérification (par étape)

1. `typecheck`, `lint`, `test:unit` verts.
2. Aucun DDL (table existante).
3. `npx vercel --prod --yes`, puis sonde : `/observability` 200 sans chiffre, `/observability/signals`
   401 sans jeton et 200 avec ; un message réel → trace visible avec `servedBy` renseigné.
4. `docs/conception/observability.md`, `CHANGELOG.md`, `presentation.md` (corriger « 10 métriques
   sans source » et l'affirmation « la latence est jetée »).

## 11. Ouvert

- Rétention de `audit_logs` : aucune aujourd'hui ; à décider avec P2-1.
- Index sur `audit_logs(action, created_at)` : inutile au volume actuel (≈ 20 lignes/jour) ; à poser
  si la lecture dépasse 500 ms.
- Seuils : tous provisoires, à recalibrer après deux semaines de données réelles.
