# Règles de conception des outils — Marcel

> **Portée** : les 16 outils des 5 agents Mastra (`src/features/*/application/tools/`), relus le
> 2026-12-11 contre la branche `refactor/cleanup-20260810`.
> **Rapport à `docs/tool-design-audit.md`** : cet audit (2026-08-25, 13 outils) constate module par
> module ; ce document **énonce les règles**. Pour chacune : *comment*, *où*, *pourquoi*, *options
> écartées et raison*. Quand le code a bougé depuis l'audit, l'écart est signalé (§ 9).
> **Convention** : tout chiffre vient du dépôt ; ce qui vient d'Internet est marqué **[Web]** et
> sourcé en §11. Ce qui est ma déduction est marqué †.

## 0. Inventaire

| Effet | Outils |
| --- | --- |
| **read** (10) | `findEmployeeByEmail`, `findPersonByName`, `getEmployeeProfile`, `findExpertise`, `getChannelHistory`, `listChannels`, `getUserConversations`, `searchKnowledge`, `getNotificationHistory`, `readAttachment` |
| **write** (6) | `generateDocument`, `sendNotification`, `scheduleReminder`, `updateOnboardingStatus`, `scheduleCandidateInterview`, `inviteToChannel` |

Câblage : `src/shared/agent-capabilities.ts` (`AGENT_TOOLS`, `TOOL_EFFECTS`) — déclaré **une seule
fois**. Agents : `onboardingOrchestrator` (7 outils), `notificationAgent` (7), `knowledgeAgent` (6),
`recruitmentAgent` (1), `documentReaderAgent` (1).

---

## A. Principes directeurs

### R1 — Une consigne est probable, le code est garanti
- **Comment** : tout comportement dont la violation coûte (citer le destinataire, couvrir les
  extraits, interdire le markdown, appeler un autre outil) est fait par du code, pas demandé au modèle.
- **Où** : `recipient` nommé par le handler ; couverture des extraits placée par le code ;
  lecture en direct de `searchKnowledge` ; texte des rappels écrit par le code.
- **Pourquoi** : plusieurs consignes ont été mesurées en échec en production (le nombre exact
  n'est pas dérivé : `CLAUDE.md` en donne trois valeurs).
- **Écarté** : durcir la consigne (reformuler, mettre en majuscules) — remesuré inopérant.

### R2 — Un outil n'annonce jamais un état qu'il n'a pas constaté
- **Comment** : le statut est posé **après** l'E/S ; le verdict nomme ce qui s'est passé
  (`delivery`, `reason`) ; une dégradation est un résultat, pas un silence.
- **Où** : `sendNotification` (statut après le `try`), `OnboardingOutcome` (`completed | degraded |
  failed` + `degradedSteps`), `generateDocument` (verdict de livraison).
- **Pourquoi** : trois occurrences du même défaut (`Sent` avant l'envoi, `emailSent:false` sous
  `status:'success'`, `documents.content` perdu sans bruit).
- **Écarté** : un booléen « ok » — il dit qu'il faut réparer, jamais quoi.

### R3 — On retire de quoi mentir plutôt que d'interdire de mentir
- **Comment** : ne pas rendre au modèle la donnée qu'il déformerait.
- **Où** : `scheduleReminder` ne rend plus `scheduledAt` mais `deliveredOn` (« le lundi 24 août au
  matin ») ; le permalink Slack n'est jamais rendu (il rouvrirait la porte aux faux liens).
- **Écarté** : consigne « ne promets pas l'heure exacte » (R1).

### R4 — Ce que le dépôt dérive est juste, ce qu'il recopie dérive
- **Comment** : listes, partitions et frontières sont calculées depuis `AGENT_TOOLS` /
  `TOOL_EFFECTS`.
- **Où** : `agentToolBoundary(tools)`, routage par capacités, `READ_ONLY_TOOL_NAMES` =
  `toolsWithEffect('read')`, test `agent-wiring-is-derived`.
- **Écarté** : listes rédigées à la main — l'une gardait `getTaskList` après son retrait.

---

## B. Schéma d'entrée

### R5 — Schéma plat : aucun `allOf / anyOf / oneOf / $ref`
- **Où** : `tests/unit/tools/tool-schema-flatness.test.ts` balaie tous les `inputSchema`.
- **Pourquoi** : `z.string().pipe(z.nativeEnum(X))` sérialise en `allOf` sans `type` racine ; le
  validateur de Groq rejetait une chaîne correcte (100 % d'échec, 5ᵉ occurrence de la classe).
- **Écarté** : correctifs ponctuels — remplacés par un balayage exhaustif.

### R6 — Zod épinglé à 3.25.76 ; pas de `discriminatedUnion` ni de `\p{L}` dans un schéma
- **Pourquoi** : le parseur de schémas de l'AI SDK casse sur ces constructions.
- **Conséquence assumée** : `@mastra/memory` écarté (exige `zod ^4`) → mémoire écrite à la main.
  † La justification reste à re-vérifier contre la version 1.57 installée.

### R7 — Défauts de schéma = instrument de coût
- **Comment** : chaque champ obligatoire sans défaut est une question posée à l'humain, donc une
  étape de plus.
- **Où** : `sendNotification` 5 → 3 champs obligatoires (`channel`→`email`,
  `recipientType`→`employee`) ; `generateDocument` (`format`→`pdf`, `deliverTo`→`slack`).
- **Écarté** : énumérations « complètes » — `channel` est passé de 7 valeurs à 2 (cinq n'ont aucun
  transport ; le « quel canal ? » vu en production était l'énumération remontée à l'humain).

### R8 — Un champ n'existe que si le modèle doit le décider
- **Comment** : canal, thread, adresse **ne sont jamais** dans le schéma ; ils descendent par le
  `requestContext` (coût 0 token, non forgeable par le prompt).
- **Où** : `generateDocument`, `sendNotification`, `readSlackContext`.
- **Pourquoi** : toute valeur produite par le modèle est réputée contrôlée par un attaquant.

### R9 — Un identifiant qu'on demande au modèle est un identifiant qu'il peut inventer
- **Comment** : le serveur résout la cible ; le modèle fournit un booléen ou un nom.
- **Où** : `generateDocument.revises` (booléen, pas UUID) ; `findPersonByName` ne rend **aucun**
  identifiant sur ambiguïté ; `generateDocument` n'accepte que l'UUID résolu.
- **Pourquoi** : la mémoire ne stocke que du texte — l'UUID d'un tool-result n'est plus dans la
  fenêtre au message suivant ; et un UUID choisi par le modèle a produit 10 documents sous le même
  identifiant.
- **Écarté** : `revises: uuid` (échec mesuré en production) ; second outil « reviseDocument »
  (+150 tokens à chaque aller-retour contre +25 pour un champ).

### R10 — La dérogation de rédaction vit dans le `.describe()` du champ
- **Où** : `subject` / `body` (« rédige-le, ne le demande pas »), `title`.
- **Pourquoi** : posée par agent, elle contredit `AGENT_ANTI_INVENTION_BLOCK`. Un email ou un UUID
  se **retrouvent**, une prose se **produit**.

### R11 — Pas de prose sortante libre quand le pire cas doit rester un spam
- **Où** : `scheduleCandidateInterview` : nom, date ISO, poste, lieu ; sujet et corps rendus par un
  gabarit (`interview-email.ts`). Un lien de visio est **refusé**, non retiré.
- **Pourquoi** : le pire cas d'une injection devient une invitation, jamais une fuite.

---

## C. Résultat (tool-result)

### R12 — Le résultat est projeté et borné, et l'**indépendance** est testée
- **Comment** : champs choisis un à un ; tailles plafonnées ; aucune dépendance au nombre de lignes
  ni à la longueur du contenu.
- **Où** : `tool-result-budget.test.ts` (Δ = 0 caractère entre un `content` de 10 et de 11 000).
  Mesuré : `getEmployeeProfile` 2 506 → 333 tokens, `getNotificationHistory` ≈ 9 600 → 177,
  `generateDocument` 685 → 39.
- **Pourquoi** : un tool-result est **réémis à chaque tour** ; son coût est `taille × tours restants`.
- **Écarté** : laisser un `limit` au modèle (retiré — il choisirait combien on lui facture) ;
  verrouiller sur un chiffre (il se périme, la propriété non).

### R13 — Un vide se distingue d'un identifiant qui ne désigne personne
- **Où** : `found: boolean` sur 7 lectures, `reason: 'no_match'`.
- **Pourquoi** : `{tasks: [], total: 0}` sur un UUID inconnu était indiscernable d'un employé sans
  tâche — le modèle comblait.

### R14 — Le résultat instruit (`hint`), payé uniquement en cas dégradé
- **Où** : 11 outils portent un `hint` ; absent sur le chemin nominal. Exception : `getUserConversations`
  et `searchKnowledge` n'en portaient pas à l'audit.
- **Pourquoi** : un échec muet coûte un tour de dialogue, plus cher que le `hint`.

### R15 — Ce qui doit être lu se met **dans le flux**, pas à côté
- **Comment** : la phrase de couverture est collée dans `conversation`, juste avant les extraits,
  hors de la bannière `[UNTRUSTED EXTERNAL DATA]`.
- **Pourquoi** : mesuré en production, un champ `coverage` puis un champ `hint` ont été **ignorés** ;
  un champ séparé se lit comme une métadonnée quel que soit son nom.

### R16 — La saillance plutôt que la récence, sans changer le budget
- **Où** : `excerpt-salience.ts` (décision 5, engagement 4, blocage 4, échéance 3…) ; récence en rang.
- **Écarté** : tri par LLM (un aller-retour de plus par consultation).

### R17 — Aucun `outputSchema` (état actuel)
- **État** : 0 outil sur 16 en déclare un. Mastra ne s'en sert pas pour contraindre le modèle ;
  la perte porte sur le **contrat interne** (vocabulaire de `reason` non typé).
- Voir amélioration A2 (§ 10).

---

## D. Sécurité

### R18 — Quarantaines croisées, levées à la **construction** de l'agent
- **Comment** : `assertNoOutboundTools` (tout outil agissant, d'après `TOOL_EFFECTS`, interdit sur
  `knowledgeAgent`) et `assertNoReadTools` (tout outil de lecture, ou sans entrée, interdit sur
  `recruitmentAgent`). La factory lève au démarrage. Depuis le 2026-12-14 les effets sont à trois
  valeurs (`read`, `write-internal`, `write-external`) et `defineAgent` applique aussi le plafond de
  15 outils et refuse un `write-external` sans approbation ni droit requis.
- **Pourquoi** : la conjonction **lecture agrégée + écriture externe** se forme par deux côtés.
  Scénario cité dans le code : « envoie à ce candidat un récapitulatif de #engineer-karyl ». Même
  famille que la « triade létale » [Web].
- **Écarté** : poser `scheduleCandidateInterview` sur `notificationAgent` (option la moins chère,
  mais il porte trois lectures) ; un seul garde (laisse un côté ouvert).
- **Limite** : garde par **préfixe de nom** jusqu'au 2026-12-11 ; A5 (faite) la fait lire `TOOL_EFFECTS` (un outil sans entrée est traité comme agissant).

### R19 — Les PERSONNES se partagent entre agents, les CANAUX non
- **Où** : `findExpertise` sur 3 agents (+75 tokens/aller-retour, publié comme non autofinancé) ;
  `getChannelHistory` et `getUserConversations` restent au seul `knowledgeAgent`.
- **Pourquoi** : éviter l'agent switch qui arrachait le fil, sans former le canal d'exfiltration.

### R20 — Autorisation décidée par le code, avant toute lecture en base
- **Où** : `canReadPersonRecord` (profil, historique, document), `canPerformSideEffects`
  (`updateOnboardingStatus`, `scheduleReminder`) ; règle écrite une fois (`mayTouchRecord`) : son
  dossier toujours, celui d'autrui au niveau `full` ⟺ `slack_directory.role = 'manager'`.
- **Test** : le repository n'est **jamais appelé** sur un refus. Un test par outil à effet
  (`acting-tools-require-requester.test.ts`, couvre le 14ᵉ d'avance).
- **Écarté** : décider sur `title` ou le domaine d'email (champs édités par leur porteur).

### R21 — Le chemin email ne devient pas un oracle
- **Comment** : on passe l'identifiant résolu (ou `null`) à la garde ; même verdict que l'adresse
  désigne quelqu'un ou personne.

### R22 — Les droits descendent par le `requestContext`, jamais par la fenêtre du modèle
- **Où** : `slackEmployeeId`, `slackAccessLevel` ; `createRequestContextGuard` refuse (400) toute clé
  de préfixe `slack` dans un corps HTTP ; `createToolExecutionGuard` ferme `/api/**/tools/*/execute`.
- **Écarté** : assainir (retirer les clés en silence) — une usurpation ressemblerait à un succès partiel.

### R23 — Tout contenu produit par le modèle et sortant est filtré, à deux endroits
- **Où** : `buildDocumentOutline` (domaine, point incontournable) + le tool (persistance, journal).
  Contrat différent de Slack : on retire l'occurrence et on **garde** le livrable.
- **Pourquoi** : `sanitizeAgentOutput` ne voit que `response.text` ; les arguments d'outil y
  échappaient (marqueurs internes imprimés dans de vrais PDF).

### R24 — Tout texte de tiers entrant par un outil est assaini
- **Où** : `title` de `findPersonByName` (`untrusted-person-fields.test.ts`).

### R25 — Action irréversible = préparer, relire, confirmer (hors portée du modèle)
- **Où** : `scheduleCandidateInterview` rend `awaiting_confirmation` ; l'envoi vit dans
  `handleMessage`. La table ne porte que des **champs** ; sujet/corps **re-rendus** et date
  **re-validée** au « oui ». Confirmation par « oui/non » (le bouton a disparu : trop lent à froid).
  La question d'accueil **prime** sur le « oui ».
- **Écarté** : outil qui envoie directement ; stocker le corps (primitive d'envoi arbitraire).
- Voir A4 pour l'alignement sur `requireApproval` [Web].

---

## E. Fiabilité

### R26 — La prise est l'écriture, et elle rend un compte
- **Où** : `clear()` de `pending_interview_email`, `claimForDispatch` (`UPDATE … WHERE status IN …`,
  lecture de `rowsAffected`). Contrat testé sur **les deux** implémentations, la Drizzle contre une
  vraie base libsql.
- **Écarté** : `find` puis `delete` conditionnel (rouvre la course → candidat convoqué deux fois).

### R27 — Une prise qui ne se termine jamais est reprise
- **Où** : `sending` rendu par `findPending()` et repris au-delà de `STRANDED_CLAIM_MS` (6 h), très
  au-dessus de `maxDuration` (60 s). Sur échec réparable on **rend** la prise ; jamais sur un
  destinataire introuvable.

### R28 — Idempotence des outils agissants
- **Où** : `src/shared/idempotency/` (`guard.ts`, `run-key-store.ts`) + `drizzle-run-key-store`
  (table `tool_run_keys`, **partagée** entre instances), repli sur la mémoire de l'instance si le
  registre est illisible. Présente dans `generateDocument`, `sendNotification`, `scheduleReminder`,
  `updateOnboardingStatus`, `scheduleCandidateInterview`.
- **Pourquoi** : 7 documents et 3 emails identiques en 8 minutes. Sur `revises`, l'empreinte du
  contenu entre dans la clé, sinon la garde rejetterait la correction.

### R29 — Les bornes d'un run sont du code
- **Où** : `agentCallBounds` (`run-deadline.ts`) : `maxSteps: AGENT_MAX_STEPS` et
  `AbortSignal.timeout` plafonné par l'échéance de la fonction (60 s − marge 5 s).
- **Écarté** : back-off générique par outil — le dernier maillon plafonne en **requêtes** (4/min),
  attendre ajoute de la latence sans changer l'issue.

### R30 — Dégrader nommément, ne pas lever hors cas défini
- **Comment** : `readSlackContext` ne lève jamais (`undefined` hors Slack = cas normal). Le repli
  email de `generateDocument` couvre **tout** échec de livraison Slack. **Aucun repli sur une
  création** après un échec de révision (« j'ai corrigé » serait un mensonge fabriqué par le repli).
- **Contrat d'échec** : on **lève** quand le destinataire est introuvable (`sendNotification`,
  `scheduleReminder`) ; on **rend un verdict** ailleurs. † Cette ligne de partage n'était écrite nulle part.

### R31 — Le repli d'un fournisseur ne change pas le contrat du produit
- **Où** : borne de 5 Mio des pièces jointes dans le **domaine** ; `assertEmailAttachmentsFit` lève ;
  `BrevoAdapter` reçoit le même `fromName` que SMTP.

---

## F. Orchestration

### R32 — Le routage est déterministe, dérivé des capacités, hors du modèle
- **Où** : 4 temps (échappement symétrique → collant → thématique → défaut). Une bande thématique
  déloge un fil **seulement si** l'agent en cours ne porte pas l'outil exigé (`overridesSticky`
  admis seulement pour une capacité servie par exactement un agent).
- **Écarté** : routage par le modèle (un aller-retour de plus) ; passation entre agents (aucun
  mécanisme n'existe — la consigne qui le prétendait a été supprimée, 2 tests la protègent) ;
  fusion des agents (+80 % de schémas par tour).

### R33 — Énumération négative des outils, dérivée
- **Où** : `agentToolBoundary(tools)` : « TES SEULS OUTILS : … Rien d'autre n'existe ni n'a existé ».
  38 à 48 tokens. Jamais un « reste dans ton domaine ».
- **Pourquoi** : le vide était comblé par de la prose inventée (liens, règles métier, rappels fictifs).

### R34 — L'état multi-tours ne passe pas par les outils
- Mémoire = texte seul, fenêtrée en **tokens**, tours d'un autre agent préfixés `[autre agent]`.
  Les chaînes (≤ 5 étapes) passent le résultat d'une étape à la suivante par `shared/chain/result-passing.ts`.

### R35 — Neuf court-circuits sans modèle, miroir exact
- `isAnsweredWithoutModel` doit refléter chaque court-circuit (test par entrée) ; sinon un geste
  gratuit est facturé au quota.

---

## G. Évaluation

### R36 — Verrouiller une **propriété** de la surface, pas une instance
- `tool-schema-flatness`, `tool-result-budget`, `untrusted-person-fields`, et douze tests de
  qualité (`claimed-invariants`, `agent-wiring-is-derived`, `guards-are-mounted`…).

### R37 — Corpus à deux colonnes ; scénario avec assertion sur ce qu'il prétend vérifier
- Exemples : `distress.test.ts` (positifs **et** négatifs) ; deux scénarios de campagne étaient
  « décoratifs » ou démentaient une phrase vraie.

### R38 — Chaque correctif porte sa mesure
- Avant/après en production, sondes à zéro token (`probe-*.mts`), jamais « ça devrait marcher ».

---

## 9. Écarts entre l'audit d'août et le code d'aujourd'hui

| Dette de l'audit | État au 2026-12-11 |
| --- | --- |
| #3 Aucun `maxSteps` | **Fermée** : `agentCallBounds` pose `maxSteps` et le délai |
| #4 Idempotence 2/5 et par instance | **Fermée** : 5 outils agissants, registre partagé `tool_run_keys` |
| #5 `READ_ONLY_TOOL_NAMES` recopié | **Fermée** : dérivé de `TOOL_EFFECTS` |
| #1 Appels d'outils non persistés | **Partielle** : `AGENT_RUN` (audit) enrichi des outils appelés (palier, outils, maillons) ; † pas de trace par appel avec `reason` ni durée par outil — à vérifier |
| #2 Aucun `outputSchema` | **Ouverte** (0/16) |
| #6 Aucun outil réversible | **Ouverte** (pas de `cancelReminder`) |
| #7 `reason` non typé | **Ouverte** |
| #8 Pas de timeout/retry par outil | **Ouverte** |
| #9 Pas d'éval de la décision d'appeler | **Partielle** : `npm run eval` (jeu dev + holdout) existe pour le routage ; † non vérifié pour la sélection d'outil |
| #10 Quarantaines par préfixe | **Fermée le 2026-12-11** (A5) : les quarantaines lisent `TOOL_EFFECTS`, fail-closed |

Nouveaux outils depuis l'audit : `listChannels`, `inviteToChannel` (réservé au manager),
`readAttachment` (agent à outil unique, quarantaine par liste d'AUTORISÉS).

---

## 10. Améliorations proposées après recherche

Classées par **rapport valeur / effort** ; chacune dit ce qui existe déjà et ce que la source
apporte. Aucune n'est appliquée.

| # | Amélioration | Source | Existant | Effort |
| --- | --- | --- | --- | --- |
| **A1** | **Éval de sélection d'outil** : jeu de phrases → (outil attendu, arguments) mesuré à chaque changement de prompt/schéma, avec transcriptions des échecs relues pour améliorer descriptions et schémas | Anthropic, BFCL/τ-bench [Web] | `npm run eval` pour le routage ; rien sur le choix de l'outil | moyen |
| **A2** (reasons : faite le 2026-12-14 ; `outputSchema` posé outil par outil à la migration) | **`outputSchema` + union TypeScript des `reason`** : un `const REASONS = [...] as const` partagé, le schéma en dérive ; ferme R17 et fusionne les 5 synonymes | Mastra (`outputSchema` dans `createTool`) [Web] | `reason` par convention (21 codes) | faible |
| **A3** | **Lever `maxSteps`/délai par agent** et compter les appels par outil et par run (garde-fou de boucle : même outil, mêmes arguments, > N fois) | Akka, guides d'idempotence [Web] | borne globale | faible |
| **A4** | **Approbation native Mastra (`requireApproval`)** pour les écritures externes à un tiers (`sendNotification` hors salarié, `inviteToChannel`) plutôt qu'une machine « oui/non » écrite à la main — **à mesurer** : exige un stockage de snapshots et un flux de reprise, que le serverless et le « oui » par message rendent délicat. Garder la machine actuelle tant que la preuve n'est pas faite | Mastra HITL [Web] ; aligne sur « Least Agency » OWASP [Web] | confirmation « oui/non » maison | moyen, **risque** |
| **A5** (faite le 2026-12-11) | **Remplacer le préfixe de nom par un fait déclaré** : brancher `assertNoOutboundTools` / `assertNoReadTools` sur `TOOL_EFFECTS` (déjà présent) ; un outil sans entrée dans `TOOL_EFFECTS` fait lever la factory | MCP `readOnlyHint` / `destructiveHint` / `idempotentHint` [Web] | `TOOL_EFFECTS` à 2 valeurs | faible |
| **A6** (faite le 2026-12-14) | **Étendre les effets à 3 classes** : `read` · `write-interne` · `write-externe` (+ `idempotent`, `destructive`) ; l'approbation, la quarantaine et la réconciliation en dérivent | MCP annotations ; architecture commune (classes d'effet) [Web] | 2 classes | faible |
| **A7** | **Trace durable par appel d'outil** (outil, `reason`, durée, statut, clé d'idempotence) dans `audit_logs`, pas seulement le résumé d'`AGENT_RUN` | Anthropic (suivre les appels pour consolider les outils) [Web] ; dette n° 1 | `AGENT_RUN` enrichi | faible |
| **A8** | **Un seul niveau de reprise par action**, avec back-off + jitter, pour les E/S non-LLM (Slack, SMTP) ; désactiver les autres niveaux ; et un disjoncteur par outil (N échecs consécutifs → arrêt) | guides idempotence / circuit breaker [Web] | aucune reprise dans `src/` | moyen |
| **A9** | **Vérifier avant de réessayer** : après un timeout d'écriture, relire l'état (la clé d'idempotence ou la ligne) avant de rejouer — l'idempotence ne couvre pas les échecs partiels | préprint « verified tool calls » [Web] | clé d'idempotence seule | moyen |
| **A10** | **`cancelReminder`** (cible résolue côté serveur, jamais un UUID donné par le modèle ; R9) | audit dette n° 6 | absent | moyen |
| **A11** | **Trois formes de réponse** `concise` / `detailed` seulement si un outil devient volumineux ; **ne pas** l'ajouter aujourd'hui : R12 plafonne déjà, et un champ de plus coûte des tokens à chaque tour | Anthropic [Web] | résultats bornés | — (écarté pour l'instant) |
| **A12** | **Tool search / chargement différé** — **non pertinent** : 1 à 7 outils par agent ; le gain apparaît au-delà de dizaines d'outils. Réexaminer si un agent dépasse ≈ 15 outils (borne de l'architecture commune) | Anthropic advanced tool use [Web] | — | — (écarté) |

**Ce que la recherche confirme sans rien changer** (le dépôt le fait déjà) : moindre privilège par
outil et « Least Agency » (R18–R22) ; erreurs actionnables (R14) ; peu d'outils par agent (R33,
« la barre pour ajouter un outil est haute ») ; idempotence + réconciliation (R26–R28).

**Ordre recommandé** : A5 → A2 → A7 → A3 (tout faible, tout en code) ; puis A1 (la plus utile,
car elle mesure la décision d'appeler) ; A8–A10 ensuite ; A4 seulement après une maquette.

---

## 11. Sources [Web]

Lues via résultats de recherche (extraits), pas via la page entière — vérifier avant de citer :
- Anthropic, *Writing effective tools for agents* — https://www.anthropic.com/engineering/writing-tools-for-agents
- Anthropic, *Seeing like an agent* — https://www.claude.com/blog/seeing-like-an-agent
- Anthropic, *Advanced tool use* — https://www.anthropic.com/engineering/advanced-tool-use
- OWASP, *Top 10 for Agentic Applications 2026*, ASI02 Tool Misuse — https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/
- OWASP, *LLM03:2026 Excessive Agency* — https://genai.owasp.org/llm2026/llm032026-excessive-agency/ (numérotation LLM03:2026 vs LLM06:2025 non tranchée)
- Willison, *The lethal trifecta* — https://simonwillison.net/2025/jun/16/the-lethal-trifecta/
- Mastra, *Agent approval* — https://mastra.ai/docs/agents/agent-approval
- MCP, *Tool annotations* — https://modelcontextprotocol.io/community/interest-groups/tool-annotations.md (valeurs par défaut non confirmées sur la spécification)
- Berkeley Function-Calling Leaderboard — https://gorilla.cs.berkeley.edu/leaderboard ; τ-bench (ICLR 2025)
- Akka, *Retry without repeating side effects* — https://akka.io/guides/retry-without-repeating-side-effects ; articles dev.to sur l'idempotence des appels d'outils (sources informelles : seuils type N=3 ou TTL 24 h = exemples, pas des normes)
- Préprint *Verified Tool Calls Improve LLM Agent Reliability Under Non-Atomic Failures* — https://huggingface.co/papers/2608.02645.md

**Non vérifié** : les chiffres d'économie de tokens (« −85 % » du tool search) viennent de blogs
tiers ; aucun chiffre sur l'effet des « exemples d'usage » n'a été trouvé.
