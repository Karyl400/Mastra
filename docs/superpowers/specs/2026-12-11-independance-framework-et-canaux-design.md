# Indépendance du framework d'agents et des canaux de messagerie — spécification

> Statut : **brouillon à relire** (2026-12-11). Aucun code écrit. Voie « architecturale » : cette
> spec est suivie, après validation, d'un plan d'implémentation (`writing-plans`).
> Décision d'origine (utilisateur) : « le but, c'est que le code ne dépende pas du framework »
> — Mastra, eve, AI SDK, etc. sont des exemples, pas une liste fermée. Même principe pour les
> canaux (Slack, Teams, Discord, Telegram…).

## 1. Constat mesuré (2026-12-11)

| Fait | Mesure |
| ---- | ------ |
| Fichiers de `src/` important `@mastra/*` | **41** |
| Tools écrits avec `createTool` | **16** (`features/*/application/tools/`) |
| Agents construits avec `new Agent` | **5** + 1 dans `model-fact-summarizer.service.ts` |
| Workflows (`createWorkflow`/`createStep`) | **1** workflow, 4 fichiers d'étapes (`onboarding/application/workflows/`) |
| Appels `agent.generate(...)` | 2 : `agent-pipeline.ts:303` et `model-fact-summarizer.service.ts:69` |
| Modules de `src/shared/` qui importent `@mastra` | 4 : `slack-request-context.ts` (`RequestContext`), `model-fallback.ts` et `model-health.ts` (`ModelWithRetries`), `security/api-auth.ts` (`MastraAuthConfig`) |
| Fichiers important `@slack/*` | 6, tous en `infrastructure/` |

Lecture : `domain/` est déjà indépendant (garde-fou `architecture.test.ts`). Ce qui lie le code à
Mastra, c'est **la couche `application/`** (tools, agents, workflow) et **quatre modules de
`shared/`**. Le seul point où le code *consomme* un agent est étroit : `agent.generate(messages,
{ requestContext, … })`, dont le handler ne lit que `response.text`, `response.toolCalls` et
l'usage.

Côté canaux, Slack est déjà derrière des ports (`slack-workspace.port.ts`, `providers.ts`), mais
le handler (`features/notification/infrastructure/handlers/`, ≈ 4 100 lignes) est écrit *pour*
Slack : signature HMAC, ACK en 3 s, portier, mrkdwn, clés `slack*` du contexte de requête.

## 2. Objectifs et non-objectifs

**Objectifs**
1. Aucun import d'un framework d'agents hors d'un **adaptateur unique par framework**.
2. Un tool, un agent, une conversation se décrivent dans un vocabulaire **à nous** ; changer de
   framework = écrire un adaptateur, pas réécrire 16 tools.
3. Même principe pour les canaux : le cœur raisonne en « message entrant / réponse sortante /
   fichier / personne », une classe par plateforme.
4. Chaque étape est **livrable seule**, suite verte à chaque commit (`typecheck` + `test:unit`).
5. **Trajectoire d'échelle** (§11) : le projet est potentiellement scalable à grande échelle ;
   les frontières posées maintenant doivent permettre d'y aller sans réécriture, tout en restant
   simples à exploiter aujourd'hui. Décision de l'utilisateur (2026-12-11) : on raisonne à long
   terme, pas sur la seule charge actuelle.

**Non-objectifs**
- Une interface qui « représente un framework » : mauvais objet (voir §3). On abstrait ce que
  *nous* demandons au framework, pas le framework.
- Un second framework en production. Il n'en est pas besoin pour que l'abstraction soit utile ;
  un adaptateur de test suffit (§6).
- Abstraire les workflows durables génériquement (§5.3).
- Exécuter la migration Postgres elle-même : la spec en fixe la **direction** (§11.1) ; son plan
  chiffré et son ADR sont un livrable distinct, et aucun DDL de production n'est fait sans accord
  explicite.

## 3. Principe : porter ce que NOUS exigeons, pas ce que le framework offre

Les frameworks diffèrent par leur modèle (mémoire, durabilité, orchestration). Une interface
« framework » finirait au plus petit commun dénominateur, ou laisserait fuir les détails du
premier adaptateur écrit. Ce que ce dépôt exige réellement d'un runtime tient en quatre choses :
déclarer des **outils**, déclarer des **agents**, **exécuter** un agent sur des messages avec un
contexte, **lire la trace** de ce qui s'est passé. Ce sont les quatre ports ci-dessous.

## 4. Axe 1 — Runtime d'agents

### 4.1 Les ports (dans `src/shared/agent-runtime/`, TypeScript pur)

```ts
export type ToolEffect = 'read' | 'write';

export interface ToolSpec<I = unknown, O = unknown> {
  readonly id: string;
  readonly description: string;
  readonly effect: ToolEffect;
  readonly inputSchema: ZodType<I>;
  readonly outputSchema?: ZodType<O>;
  readonly execute: (input: I, ctx: ToolCallContext) => Promise<O>;
}

export interface ToolCallContext {
  readonly request: RequestScope | undefined;
}

export interface AgentSpec {
  readonly id: string;
  readonly instructions: string;
  readonly tools: readonly ToolSpec[];
}

export interface AgentRunner {
  run(agent: AgentSpec, messages: readonly ChatMessage[], options: RunOptions): Promise<AgentRun>;
}

export interface AgentRun {
  readonly text: string;
  readonly toolCalls: readonly { readonly name: string; readonly input: unknown }[] | null;
  readonly usage: { readonly inputTokens: number; readonly outputTokens: number } | null;
  readonly steps: number | null;
}
```

- `effect` reprend `TOOL_EFFECTS` : la déclaration passe **dans** le tool (une seule source), et
  `agent-capabilities.ts` en dérive. Les quarantaines (`isActingTool`, A5) lisent déjà cette table.
- `outputSchema` rend possible l'amélioration **A2** sans nouveau mécanisme.
- `toolCalls: null` signifie « trace illisible », distinct de `[]` — règle déjà posée pour la
  réconciliation FAIT/NARRATION (`null` ≠ zéro appel).
- `RequestScope` remplace `RequestContext` de Mastra : un objet neutre portant les clés `slack*`
  (futures `channel*`). Les clés restent la frontière de confiance (`request-context-guard`).

### 4.2 Les adaptateurs (un fichier chacun, sous `src/infrastructure/agent-runtimes/<nom>/`)

- `toMastraTool(spec)` → `createTool({ id, description, inputSchema, execute })`.
- `MastraRunner implements AgentRunner` → construit/met en cache les `Agent`, appelle `generate`,
  **normalise** la trace (`chunk.payload.toolName` → `name`).
- `FakeRunner` (tests) : réponses et appels d'outils scénarisés, déterministe.

Câblage : exclusivement `src/mastra/index.ts`, comme aujourd'hui (règle « factories + câblage
unique »).

### 4.3 Ce qui reste dans l'adaptateur (les fuites, assumées)

| Particularité | Où elle vit |
| ------------- | ----------- |
| Chaîne de repli des modèles (`makeModelChain`, `ModelWithRetries`) | adaptateur (config du runtime), `model-fallback.ts` y migre |
| Piège Groq `OpenAISchemaCompatLayer` → `strict: false` par outil | option d'adaptateur, déclarée par tool via un indicateur neutre (`optionalFieldsSafe`) |
| Version de Zod épinglée (3.25.76) | contrainte de l'adaptateur Mastra, pas de la spec |
| Forme de la trace (`chunk.payload.toolName`) | normalisée dans `MastraRunner` |
| `markStepOutcomes` (enveloppe des tools) | devient un décorateur de `ToolSpec`, indépendant du runtime |
| `MastraAuthConfig` (`api-auth.ts`) | reste côté serveur HTTP Mastra, hors port d'agent |

### 4.4 Garde-fou (cliquet)

Un test d'architecture (famille de `architecture.test.ts`) : **`@mastra/*` est interdit hors de
`src/infrastructure/agent-runtimes/mastra/` et de `src/mastra/index.ts`**. Il démarre avec la
liste actuelle des 41 fichiers en **dette nommée** ; un second test fait rougir toute entrée dont
l'arête a disparu, donc la liste ne peut que rétrécir (même mécanique que la dette
infrastructure↔infrastructure).

## 5. Plan par étapes (chaque étape = un commit vert)

1. **Ports + `FakeRunner` + test de contrat** (aucun code existant touché).
2. **`toMastraTool` + `MastraRunner`** ; le handler appelle `AgentRunner` à la place de
   `agent.generate` (`agent-pipeline.ts:303`). Comportement identique, vérifié par les tests du
   handler existants.
3. **Tools, un par un** : chaque `createTool` devient une `ToolSpec` (un commit par tool, 16
   commits ; ordre : les lectures simples d'abord, `generateDocument` et `sendNotification` en
   dernier). Le `effect` passe dans le tool ; `TOOL_EFFECTS` devient dérivé.
4. **Agents** : `new Agent` → `AgentSpec` (5 + le résumeur de faits). Les quarantaines
   (`assertNoOutboundTools`, `assertNoReadTools`) lisent `ToolSpec.effect`.
5. **`shared/`** : `RequestContext` → `RequestScope` ; `model-fallback` migre dans l'adaptateur.
6. **Workflow** (§5.3).
7. **Activer le cliquet §4.4** avec la dette restante, puis la vider.

### 5.3 Le workflow d'onboarding

Un seul workflow, quatre étapes, dont le contrat est déjà « best-effort avec verdict »
(`OnboardingOutcome`). **Révisé le 2026-12-11** : la première version de cette spec proposait de
le réécrire en fonction ordinaire, au motif qu'aucune reprise après crash n'est câblée
aujourd'hui. Ce raisonnement portait sur la charge actuelle ; à grande échelle, la reprise après
crash, les relances et l'attente d'un événement humain deviennent nécessaires. Décision
proposée : un port **`WorkflowRunner`** (définir des étapes, les exécuter, reprendre une
exécution interrompue, lire son verdict) derrière lequel vit un moteur durable. Le moteur de
Mastra est le premier adaptateur ; un adaptateur « fonction ordinaire » sert aux tests et au
développement local. Le contrat de verdict `OnboardingOutcome` ne change pas.

## 6. Tests de contrat

Une suite `agentRunnerContract(makeRunner)` exécutée contre **chaque** adaptateur : texte rendu,
appels d'outils tracés avec le bon nom, `toolCalls: null` quand la trace est illisible, erreur
d'outil propagée, `RequestScope` visible par l'outil. `FakeRunner` la passe en tête : si
l'abstraction épouse sans le dire une forme de Mastra, un faux runner écrit sans Mastra
échouerait à la satisfaire. C'est la parade au risque « abstraction à un seul adaptateur ».

## 7. Axe 2 — Canaux de messagerie

### 7.1 Port (dans `notification/domain/ports/channel.port.ts`)

```ts
export interface ChannelAdapter {
  readonly id: 'slack' | 'teams' | 'discord' | 'telegram';
  verifyAndParse(request: RawInbound): Promise<InboundMessage | InboundIgnored | InboundRejected>;
  acknowledge(request: RawInbound): Response;
  reply(target: ConversationRef, text: string): Promise<SentRef>;
  update(sent: SentRef, text: string): Promise<void>;
  sendFile(target: ConversationRef, file: OutboundFile): Promise<void>;
  resolvePerson(ref: PersonRef): Promise<ChannelIdentity | null>;
  downloadAttachment(ref: AttachmentRef): Promise<Uint8Array>;
  readonly capabilities: { readonly threads: boolean; readonly edit: boolean; readonly files: boolean };
}
```

- Le cœur (routage, court-circuits, mémoire, limitation de débit, autorisation) reçoit des
  `InboundMessage` neutres : `conversationId`, `author`, `text`, `isDirect`, `attachments`.
- `capabilities` évite le plus petit commun dénominateur : le cœur dégrade selon ce que le canal
  sait faire (pas de `update` → pas de marqueur de progression remplaçable).

### 7.2 Ce qui est propre à Slack et part dans `SlackChannelAdapter`

Signature HMAC et fenêtre de 5 min ; ACK en moins de 3 s et portier de la fonction Vercel ;
dédup `event_id`/`ts` (la clé de dédup devient `channel.dedupKey`) ; conversion markdown → mrkdwn ;
`files.uploadV2` et le permalink doublement imbriqué ; `users.info`, `conversations.members` ;
Block Kit (cartes déjà postées uniquement). Le port d'appartenance de canal
(`SlackChannelHistoryAdapter.isMember`) devient un port « source de connaissance ».

### 7.3 Plan par étapes (après l'axe 1, ou en parallèle car indépendant)

1. Types `InboundMessage` et port `ChannelAdapter` ; `SlackChannelAdapter` enveloppe l'existant
   **sans changer de comportement**.
2. Le handler consomme `InboundMessage` ; les 9 court-circuits et leur miroir
   (`isAnsweredWithoutModel`) ne lisent plus de champ Slack brut.
3. Clés de `RequestScope` : `slack*` → `channel*` + `channelKind`, en gardant le préfixe surveillé
   par `request-context-guard` (un test vérifie déjà que toutes les clés portent le préfixe).
4. Un second adaptateur **réel** seulement quand le multi-canal est relancé ; d'ici là,
   `FakeChannelAdapter` + suite de contrat (comme §6).

## 8. Décisions ouvertes (à trancher avant le plan)

1. **Emplacement des ports** : `src/shared/agent-runtime/` (proposé) ou une feature dédiée ?
2. **Workflow durable derrière un port `WorkflowRunner`** (§5.3, révisé) : accord ?
3. **Séquencement** : axe 1 seul d'abord (proposé), ou axes 1 et 2 ensemble ?
4. **Lien avec les améliorations A2/A7/A3** de `docs/regles-tool-design.md` : les faire *dans*
   la migration (le `ToolSpec` porte `outputSchema` et le comptage d'appels) ou après ?
5. **Étiquette `optionalFieldsSafe`** : nom et sémantique neutres pour le piège Groq, ou option
   propre à l'adaptateur Mastra, déclarée dans sa configuration ?
6. **Postgres** (§11.1) : direction validée ? Si oui, quand lancer son ADR et son plan chiffré
   (avant l'axe 1, ou en parallèle) ?
7. **Identifiant d'organisation** (§11.3) : poser `organization_id` dès la migration Postgres
   (proposé) ou plus tard ?
8. **File de traitement** (§11.2) : accord pour la poser derrière un port `JobQueue`, avec un
   adaptateur en mémoire d'abord ?

Les décisions 9 à 12, issues de l'architecture commune, sont en §13.4.

## 9. Risques

| Risque | Parade |
| ------ | ------ |
| Abstraction qui épouse Mastra sans le dire | `FakeRunner` + contrat (§6) |
| Régression silencieuse de comportement (trace, repli de modèles) | étape 2 sans changement fonctionnel, tests du handler inchangés |
| Chantier long (16 tools + 6 agents) | un commit par tool, suite verte à chaque pas, interruptible |
| Doc à jour : les pages `docs/conception/` ancrent des déclarations | même commit que la modification (test d'ancres) |
| Perte d'une fonction propre au framework (mémoire, durabilité) | non utilisées aujourd'hui (`@mastra/memory` écarté, workflow sans reprise) |

## 10. Hors périmètre

Exécution de la migration Postgres (la direction est en §11.1) ; choix de langage ; passage à un
autre framework en production ; nouveaux canaux réels (Telegram, Teams, Discord) ; RAG sur pièces
jointes (spec A).

## 11. Trajectoire d'échelle

**Principe.** Poser *maintenant* les frontières qui rendent la montée en charge possible
(ports, identifiant d'organisation, file derrière une interface) et **repousser** ce qui est
coûteux à exploiter (cluster, partitionnement, réplicas) jusqu'à ce qu'une mesure le justifie.
Chaque élément ci-dessous est utile à petite échelle ou neutre en coût.

### 11.1 Base de données : direction Postgres

Turso/libSQL est un moteur à écrivain unique ; Postgres gère les écritures concurrentes, la
réplication, les pools de connexions, `pgvector` (RAG sur pièces jointes) et le partitionnement.
La migration coûte plus cher avec chaque table et chaque ligne de plus : mieux vaut la faire tôt.
Coûts identifiés dans ce dépôt : réécriture de `schema.ts` en dialecte Postgres ; `rowsAffected`
→ `rowCount` dans les prises atomiques (dédup Slack, rappels, e-mail d'entretien) ; index FTS5
de la base de connaissance → `tsvector` ; contrats de dépôt aujourd'hui vérifiés contre une base
libsql locale → Postgres de test en conteneur ; migration des données de production (DDL avant
déploiement, accord explicite). Les dépôts passent déjà par des ports : la bascule reste dans
`infrastructure/`. Livrable distinct : ADR + plan chiffré. *Non vérifié* : le support vectoriel
natif de libSQL ; à confirmer avant de comparer.

### 11.2 Traitement des messages : file durable

Aujourd'hui, la réponse part en tâche de fond de la requête (`waitUntil`, ou détachement hors
Vercel). À grande échelle il faut un traitement garanti, repris après crash, avec une
concurrence contrôlée. Port **`JobQueue`** (publier, consommer, accuser réception, réessayer
avec arrêt) ; adaptateur en mémoire d'abord (comportement actuel), adaptateur durable ensuite
(base ou courtier, à choisir sur mesure). Le handler ne fait plus que : vérifier, prendre la
clé de dédup, publier, accuser réception. Les caches par instance (identité 12 h, dédup local)
restent des optimisations ; la source de vérité est toujours partagée.

### 11.3 Multi-organisation

Le schéma suppose un seul workspace. Un `organization_id` sur chaque table et dans chaque clé
(dédup, conversation, limitation de débit, annuaire) est bien plus simple à poser pendant la
migration Postgres qu'après. Il descend par `RequestScope` (§4.1) ; l'autorisation
(`resolveAccess`) se décide *dans* l'organisation. Sans effet fonctionnel tant qu'il n'y en a
qu'une.

### 11.4 Modèles et coût

À grande échelle, le choix et le routage des modèles, le cache de prompts, et la mesure du coût
par organisation sont un poste à part entière. Ils vivent dans l'adaptateur de runtime (§4.3) :
un changement de fournisseur ou de stratégie ne touche ni les tools ni le cœur. Le nombre
d'étapes par message reste le levier principal.

### 11.5 Observabilité

Trace par appel d'outil (amélioration **A7**, désormais produite par `AgentRun.toolCalls`),
comptage par outil (**A3**), métriques par organisation. Le port `AgentRunner` est le point
unique où les mesurer, quel que soit le framework.

### 11.6 Où Rust ou Go deviendraient pertinents

Seulement sur un composant dont le CPU est *mesuré* comme goulot (passerelle de flux à haut
volume, analyse de sortie). La migration de la Messages API d'Anthropic en est l'exemple : les
gains y viennent du volume, et un premier essai partiel n'avait presque rien rapporté. Les ports
de cette spec permettent ce remplacement composant par composant (étranglement progressif), sans
réécrire le reste. Aucune réécriture globale n'est justifiée.

### 11.7 Ordre proposé

1. Axe 1 (ports de runtime) et `WorkflowRunner` — frontières, sans changement fonctionnel.
2. ADR + plan Postgres, avec `organization_id` posé dans le nouveau schéma.
3. Port `JobQueue` avec adaptateur en mémoire, puis adaptateur durable.
4. Axe 2 (canaux) à la reprise du multi-canal.
5. Cluster, réplicas, partitionnement : seulement sur mesure.

## 12. Composants candidats à l'extraction (autre langage)

Rien n'est extrait aujourd'hui : aucune mesure ne le justifie. Cette section fixe les candidats
et les critères, pour qu'une extraction future soit une décision chiffrée et non une préférence.

### 12.1 Critères de décision (au moins un, mesuré)

1. **Goulot CPU mesuré** : le composant bloque la boucle d'événements de Node ou domine la
   latence p95 d'une requête, mesuré en production ou sur charge représentative.
2. **Isolation d'entrées non fiables** : le composant parse des octets fournis par des inconnus
   et un défaut mémoire ou un déni de service doit rester confiné hors du processus principal.
3. **Scalabilité indépendante** : le composant doit monter en charge (ou être redémarré) sans le
   reste de l'application.

Une préférence de langage, la performance supposée ou la nouveauté ne sont pas des critères.

### 12.2 Contraintes communes

- **Un seul langage supplémentaire** pour tout le projet, choisi au premier composant extrait :
  Rust pour le traitement de fichiers non fiables et le calcul, Go pour un service réseau.
- **Frontière = service avec contrat unique** (OpenAPI ou protobuf), dont les deux côtés sont
  générés, plus un test de contrat en CI. Jamais deux langages dans une même feature.
- **Port côté TypeScript** : le reste de l'application ne connaît que l'interface (déjà le cas
  pour `DocumentRenderer`) ; l'adaptateur TypeScript existant reste l'implémentation de secours
  et de test.
- **Traçabilité** : propagation du contexte OpenTelemetry à travers la frontière.
- **Validation aux deux bouts** : les types ne sont pas partagés, chaque côté valide.

### 12.3 Candidats

| Composant | Critère | Forme | État actuel |
| --- | --- | --- | --- |
| Extraction de texte PDF/DOCX/ZIP des pièces jointes | 2 (entrées non fiables) | service isolé ou module WASM | extracteurs TypeScript dans la feature `attachment` |
| Rendu PDF/DOCX (`pdfmake`, `docx`) | 1 (seul vrai travail CPU) | service séparé | `PdfmakeService`, `DocxService` dans le processus principal |
| Portier d'ACK Slack | aucun aujourd'hui | binaire sans dépendance | utile seulement sur Vercel ; sans objet sur Dokploy |

Ordre de préférence si une extraction devient nécessaire : extraction de pièces jointes d'abord
(le seul cas de sécurité), rendu de documents ensuite (seulement si une mesure le justifie). Le
portier n'est pas à extraire tant que l'hébergement est Dokploy.

### 12.4 Procédure

1. Mesurer (profil CPU, latence p95, taille mémoire) et consigner la mesure.
2. Écrire le contrat, puis le test de contrat contre l'implémentation TypeScript existante.
3. Implémenter le service dans le langage retenu et le faire passer au même test de contrat.
4. Basculer derrière un drapeau, comparer sorties et latences sur trafic réel, puis retirer
   l'ancienne implémentation seulement après une période de comparaison.

## 13. Règles de l'architecture commune à adapter

Source : `docs/architecture-commune.md` (fusion de trois projets d'agents). Cette section ne
l'applique pas telle quelle : pour chaque règle qui touche les ports de cette spec, elle donne
l'état du dépôt (d'après `CLAUDE.md` et les chiffres de §1, **non re-mesuré ce jour**),
l'adaptation proposée et l'endroit où elle entre dans le plan. Le document commun le dit lui-même :
*un écart est un ADR*. Les écarts assumés sont listés en §13.3.

### 13.1 Règles à adapter, par port

| Règle commune (§ du doc) | État dans ce dépôt | Adaptation | Entre dans |
| --- | --- | --- | --- |
| **Déclaration d'un outil** : effet `read` / `write-internal` / `write-external`, approbation requise, droit requis, schéma Zod ; test de contrat par déclaration (§4) | `TOOL_EFFECTS` ne connaît que `read` / `write` ; le droit est vérifié dans chaque outil | `ToolSpec` porte `effect` à trois valeurs, `requiresApproval`, `requiredRight`. `isActingTool` reste dérivé de `effect`. Tout `write-external` sans approbation fait échouer le test de contrat | §4 (ports), étape 1 |
| **Approbation** : run suspendu avant l'exécution, état persisté, reprise par `resume`, refus final 10 min pour la même signature `outil\|cible\|ressource` (§4) | Confirmation par « oui » / « non » dans `handleMessage`, état dans `pending_interview_email` : un seul cas, codé à la main | `AgentRunner` gagne `resume(runId, decision)` et `AgentRun` un état `suspended`. La confirmation actuelle devient le premier consommateur ; le refus final de 10 min est une table, pas une consigne | §4 (ports), étape 2 |
| **Bornes d'un run** : 8 étapes, 60 s, déclarées par agent, coupure journalisée et réponse écrite par le code (§4) | `agentCallBounds` dans `agent-pipeline.ts` | `RunBounds` fait partie de `AgentSpec` ; la coupure est un résultat du port, non une exception propre au framework | §4 (ports), étape 1 |
| **Au plus 15 outils par agent ; lecture agrégée + écriture externe refusée par la factory** (§4) | Quarantaines dérivées de `TOOL_EFFECTS` (A5) ; plafond non vérifié | La factory d'`AgentSpec` applique les deux règles, indépendamment du framework ; un test de contrat le vérifie sur chaque spec | §4.4 (cliquet), étape 4 |
| **Chaîne de modèles unique, erreur classée avant de basculer, disjoncteurs, capacités par maillon** (§5) | `shared/llm/model-fallback.ts` et `model-health.ts` dépendent de `ModelWithRetries` (fuite listée en §1) ; trois maillons Groq → Gemini → Mistral | Port `ModelChain` défini par nous : classification d'erreur (429 court / quota / 401-403 / 400-404-413 / erreur en flux), disjoncteur 10 min et 5 min, capacités déclarées. L'adaptateur Mastra n'en fait que le branchement | nouvelle étape « modèles », avant l'étape 5 (shared) |
| **Aucun appel de modèle ne contourne la chaîne, y compris la condensation de mémoire** (§5) | `model-fact-summarizer.service.ts` appelle `agent.generate` (§1) | Passe par `AgentRunner` / `ModelChain` comme les autres ; le test d'architecture interdit tout autre point d'appel | étape 4 |
| **Mémoire** : fenêtre en jetons, 5 faits épinglés, jamais l'état du monde ni un refus d'approbation (§6) | Déjà en place (`conversation`, `pinned_facts`) ; `@mastra/memory` volontairement écarté | Rien à changer : ces règles sont déjà indépendantes du framework. Ne pas adopter la mémoire du framework (elle recréerait une dépendance) | aucun |
| **Rétention** : durée déclarée par table, tâche quotidienne, 90 j sans condition pour une personne sans compte (§6) | ADR-007 pour `pending_interview_email` ; `notifications` et `documents` restent ouverts (CLAUDE.md) | Généraliser : chaque table personnelle déclare sa durée, vérifié par test. À traiter avec le schéma Postgres | §11.1 |
| **Stockage d'abord, tâche créée dans la même transaction, `FOR UPDATE SKIP LOCKED`, une conversation = un message à la fois, reprises 1 min puis 5 min, bail** (§3) | Déduplication par `slack_event_dedup` ; traitement en `waitUntil` ou en tâche détachée | C'est exactement `JobQueue` (§11.2) ; le contrat de port doit exiger : même transaction que le stockage, ordre par conversation, replanification, reprise après expiration de bail | §11.2 |
| **Événements sans humain** (webhook, tâche planifiée) n'atteignent jamais un agent à outils mutants (§3) | Le cron de rappels n'appelle aucun modèle (règle déjà tenue) | `ChannelAdapter` marque chaque événement `human` ou `automatic` ; le routeur refuse un agent `write-*` pour `automatic`. Test de contrat | §7.1 |
| **Expéditeur vérifié ou inconnu** selon ce que le canal prouve (§3, §8) | `resolveRequesterIdentity` propre à Slack | `resolvePerson` rend `verified` ou `unknown` ; un inconnu ne peut que déposer un message. Chaque adaptateur déclare ce que son canal prouve | §7.1 |
| **Ajouter un canal = un dossier**, agent et cœur inchangés (§11) | `ChannelAdapter` déjà proposé en §7 | Critère d'acceptation du port : un adaptateur de test (`FakeChannel`) passe la même suite de contrat sans toucher au pipeline | §7.3 |
| **Slack en Socket Mode** (§9) | Slack en HTTP signé sur `/slack/events` (ADR-011) | Le port doit supporter les deux transports : `verifyAndParse` n'a de sens qu'en HTTP. Ajouter un champ `transport: 'http' \| 'socket'` aux capacités, sans changer le choix actuel | §7.1 |
| **Séparation `server` / `agent`, protocole à 3 routes en Zod** (§2) | Un seul processus | `AgentRunner` est déjà la frontière. Prévoir son adaptateur distant (HTTP interne authentifié) : `run`, `resume`, `classify`. Le protocole est un schéma Zod dans `src/shared/agent-runtime/`, pas encore un service. Voir décision 9 | §4 (ports), étape 7 |
| **Classification par `logprobs`, seuil 0,8, revue humaine en dessous** (§5) | Routage en code par mots-clés ; aucune classification par modèle | Hors périmètre aujourd'hui. Réserver `classify` dans le port pour ne pas le refaire plus tard | décision 10 |
| **Observabilité** : table `model_calls`, historique de décision avec version et empreinte SHA-256 du prompt, audit en ajout seul, alertes (§10) | `audit_logs` ; `AGENT_RUN` journalise le maillon servi | `AgentRun` expose maillon, jetons, jetons en cache, latence, empreinte du prompt ; l'adaptateur les écrit. Audit en ajout seul par déclencheur Postgres | §11.5 |
| **Prompts versionnés, campagne d'évaluation obligatoire par PR touchant prompt, outil ou modèles** (§11) | `npm run eval` (jeu dev, holdout) ; pas de prompts en fichiers versionnés | Mettre les instructions d'`AgentSpec` en fichiers versionnés avec empreinte ; l'évaluation tourne contre `AgentRunner`, donc contre tout adaptateur | étape 4 |
| **Base : Postgres 18 + pgvector, un rôle par service, expand/contract, restauration rejouée, aucun repli SQLite en test** (§7) | Turso/LibSQL ; contrats de dépôts sur libsql | Cohérent avec §11.1. Ajouter à l'ADR Postgres : rôles par service, migrations commitées appliquées par un service dédié, tests sur vraie base | §11.1 |
| **Routes du framework qui exécutent un outil ou exposent les instructions : désactivées** (§8) | Gardes (`createToolExecutionGuard`, `createAgentApiGuard`) qui filtrent | À terme : ne pas monter ces routes du tout. L'adaptateur Mastra ne doit exposer aucune route générique du framework | étape 2 |
| **Tâches planifiées dans le processus, table de tâches, tic d'une minute** (§9) | Cron Vercel (`vercel.json`) ; Dokploy sans cron configuré | Ferme le point « couper le cron Vercel » : la table de tâches est `JobQueue` avec date d'échéance ; remplace le cron externe | §11.2 |
| **Limite de runs simultanés, les tâches attendent dans la file** (§9) | Limites de débit par personne ; pas de plafond global de runs | `AgentRunner` accepte un plafond de concurrence configuré ; au-delà, la tâche reste en file | §11.2 |

### 13.2 Valeurs de départ reprises du document commun

Ce sont des défauts, pas des mesures (le document ne justifie pas ses chiffres) : 15 outils par
agent, 8 étapes et 60 s par run, chaîne de 5 étapes (déjà en place), refus d'approbation final
10 min, disjoncteurs 10 min et 5 min, `Retry-After` jusqu'à 3 s, fil 30 j, 5 faits épinglés,
90 j sans compte, sauvegardes 14 j. Chacune est une constante nommée à un seul endroit, ajustée
par mesure.

### 13.3 Écarts assumés (un ADR chacun, au moment où ils se décident)

- **Un processus au lieu de quatre services** : conservé tant que `AgentRunner` n'a qu'un
  adaptateur local ; la séparation est préparée, pas faite.
- **Zod 3.25.76 au lieu de Zod 4** : le document suppose Zod 4 pour `@mastra/memory`, que ce
  dépôt n'utilise pas. Le passage à Zod 4 dépend du schéma des outils du modèle (piège Groq), donc
  de l'adaptateur, pas du cœur.
- **HTTP signé au lieu du Socket Mode** pour Slack, jusqu'à décision contraire.
- **Pas de monorepo pnpm par application** : un seul paquet, les frontières étant tenues par les
  ports et le test d'architecture ; le découpage en `apps/` et `packages/` n'a de sens qu'avec la
  séparation en services.
- **Node 22–24 (`engines`) au lieu de Node 26 LTS**, **ESLint au lieu d'oxlint** : sans lien avec
  l'indépendance du framework ; hors périmètre.

### 13.4 Décisions ouvertes supplémentaires

9. **Séparation `server` / `agent`** : prévoir l'adaptateur distant dès l'axe 1 (protocole Zod
   `run` / `resume` / `classify`), ou le garder pour plus tard ? Recommandation : définir le
   schéma du protocole maintenant (il est le contrat du port), ne construire le service que sur
   un besoin d'isolation des secrets ou de pannes.
10. **`classify` dans le port** : le réserver sans l'implémenter ? Recommandation : oui, une
    signature suffit.
11. **Effets à trois valeurs** : migrer `TOOL_EFFECTS` de deux à trois valeurs dès l'étape 1, ou
    après la migration des 16 outils ? Recommandation : dès l'étape 1, pour ne toucher chaque
    outil qu'une fois.
12. **Approbation généralisée** (`resume`) : la livrer avec l'axe 1, ou garder « oui / non » tant
    qu'un second cas d'usage n'existe pas ? Recommandation : définir `resume` dans le port,
    migrer la confirmation d'entretien dessus à la fin de l'axe 1.
