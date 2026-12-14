# Architecture commune des agents — présentation

Source : « Architecture commune des agents », Ridwane, 11 déc. 2026 (15 p.), fusion de trois projets d'agents.
Ce fichier la reprend section par section. Les justifications du document sont rendues telles quelles ; celles qu'il ne donne pas sont **ajoutées et marquées †** (déduites par nous, à présenter comme telles).

**En une phrase.** Un agent reçoit des messages, agit par des outils et répond ; le code tient tout ce qui doit être exact, le modèle ne fait que ce que le code ne sait pas faire, et ce qu'il fait est borné, tracé et vérifié.

---

## 1. Les huit principes

| # | Règle | Pourquoi (document) |
|---|---|---|
| 1 | **Le code décide tout ce qu'il sait décider** : identité, droits, projet, routage, dates, diagnostic sur règles. | Un modèle restitue mal ce qu'il a lu ; le code est reproductible, testable, sans appel. |
| 2 | **Le modèle ne fournit jamais ce que le serveur sait** : demandeur, canal, fil, droits, cible viennent du serveur ; les outils sont construits pour le demandeur vérifié, à chaque requête. | Tout paramètre écrit par le modèle peut être inventé ou injecté. |
| 3 | **Une garantie vit dans le code et dans un test.** Le prompt explique pourquoi le code refuse, il ne garantit rien. | Une consigne est probable, un refus en code est certain. |
| 4 | **Tout texte écrit par un tiers est une donnée** (message, journal, fichier, page) : encadré, caviardé, jamais lu comme consigne. | C'est la porte d'entrée de l'injection de prompt. |
| 5 | **Tout est borné** : étapes, durée, taille des résultats d'outils, runs simultanés. | Le coût se compte en étapes ; une boucle qui s'emballe coûte et bloque. |
| 6 | **Rien n'est perdu, rien n'est fait deux fois** : message stocké avant traitement avec son identifiant externe ; traitement interrompu repris au redémarrage. | Les canaux relivrent, les processus redémarrent. |
| 7 | **Une action risquée ou incertaine passe par un humain** : approbation avant toute mutation externe, revue humaine sous un seuil de certitude. | Le coût d'une erreur irréversible dépasse celui d'un clic. |
| 8 | **On ne devine pas** : état inconnu = dit inconnu ; mesure sans source n'affiche pas zéro ; configuration invalide = pas de démarrage. | Un silence ou un défaut plausible cache la panne quand il faudrait la voir. |

---

## 2. Services et réseau

**Quatre services** dans un Docker Compose sur Dokploy ; la base est **à côté**, pas dedans.

| Service | Fait | Détient | Exposé |
|---|---|---|---|
| `server` | Canaux, stockage, file, règles, routage, contrôle de sortie, envoi, tâches planifiées | Jetons des canaux | Routes HTTP des canaux qui en ont besoin (widget, webhooks), via Traefik |
| `agent` | Runtime Mastra : agents, outils, chaîne de modèles, mémoire, approbations suspendues | Clés des modèles et des systèmes appelés par les outils | **Rien** : réseau interne, authentifié |
| `web` | Revue humaine, administration, tableau de bord | Secret de session | Via Traefik, derrière connexion |
| `migrate` | Applique les migrations puis **s'arrête** avant les autres | — | — |

Traefik ne route que vers `server` (widget, webhooks) et `web`. Aucun port publié sur l'hôte. `agent` rejoint le réseau partagé seulement pour la base et les API externes.

**Pourquoi isoler l'agent, toujours** (document) :
1. *Les secrets se séparent d'eux-mêmes* : le processus qui lit du texte hostile (`agent`) ne détient pas les jetons des canaux ; celui qui est exposé à Internet (`server`) ne détient ni les clés des modèles ni celles des outils.
2. *Les droits en base aussi* : un rôle PostgreSQL par service ; celui de l'agent ne voit ni comptes, ni sessions, ni file.
3. *Les pannes ne se propagent pas* : un run lent ou qui sature la mémoire ne retarde ni l'accusé de réception ni la reprise.
4. *Le framework reste remplaçable* : le contrat `server` ↔ `agent` est un protocole Zod écrit une fois dans le cœur ; changer de framework ne touche que `apps/agent`.

**Coût** : un saut réseau interne (quelques ms, négligeable devant un appel de modèle) et un protocole à maintenir. **Protocole = 3 routes** : `POST /runs` (lance), `POST /runs/:id/resume` (reprend après approbation), `POST /classify` (classification structurée). L'état d'un run suspendu est persisté par l'agent ; `server` ne garde que l'identifiant.

**Écartés** : un seul processus (il réunit entrée publique, texte hostile, clés et outils) ; un service par agent métier (les agents d'un même produit partagent outils, mémoire et chaîne de modèles ; ils se séparent par leurs outils, pas par des conteneurs).

---

## 3. Chemin d'un message (10 étapes)

Un modèle n'intervient qu'aux étapes 5 et 7, toujours dans `agent`.

1. **Réception** — `server` vérifie ce que le canal prouve : connexion officielle (Slack), signature HMAC (widget, webhooks), DMARC (email). Messages du bot ignorés.
2. **Stockage d'abord** — enregistré avec son identifiant externe unique, **dans la même transaction** que sa tâche. Doublon ignoré. Accusé immédiat au canal.
3. **Prise en charge** — un worker prend la tâche (`FOR UPDATE SKIP LOCKED`). Une conversation = un message à la fois, dans l'ordre d'arrivée.
4. **Contexte et règles, en code** — expéditeur (vérifié ou non), niveau d'accès, projet/cible, limites de débit. Les cas que le code sait traiter répondent **sans modèle** : salutation, message vide ou trop long, détresse, effacement, réponse « oui/non » attendue par un état en base.
5. **Classification** (si l'agent en a une) — `POST /classify` rend type, priorité, titre, certitude ; **sous le seuil → revue humaine**.
6. **Routage en code** vers l'agent métier (§4).
7. **Run de l'agent** — `POST /runs`, message marqué donnée non fiable + tout ce que le code a calculé. `server` poste un message d'attente, remplacé par la réponse. Un outil mutant **suspend** le run : `server` présente la demande d'approbation, puis appelle `resume`.
8. **Contrôle de sortie, en code** — retrait des marqueurs internes, des liens hors liste blanche, des formes de secrets. **Réconciliation « fait / narré »** : une réponse qui prétend avoir agi sans l'appel d'outil correspondant est refusée ; refusée → réécrite **une fois** par l'agent ; refusée encore → le code écrit lui-même la réponse.
9. **Envoi et persistance** — réponse sur le canal d'origine, stockée liée au message entrant, événement d'audit.
10. **Filet** — un échec replanifie la tâche après 1 min, puis 5 min, puis la remet à une personne. Une tâche abandonnée par un processus arrêté est reprise après expiration de son bail.

**Événements sans humain** (webhook, tâche planifiée) : n'atteignent **jamais** un agent doté d'outils mutants (personne ne regarde, contenu hostile par défaut). Pipeline en code : tri, dédup, diagnostic par règles, puis au besoin commentaire d'un agent **en lecture seule**, rangé à part, jamais traité comme un fait.

**Pourquoi une file dans PostgreSQL** (document) : le message est déjà stocké à l'étape 2, la tâche naît dans la même transaction, rien de plus à opérer ; le volume d'un agent conversationnel est très loin de ce que PostgreSQL absorbe. Redis/broker écartés pour cette raison.

---

## 4. Agents et outils

**Découpe — le code choisit l'agent, le modèle ne délègue jamais.**
- Au plus **15 outils** par agent — chaque schéma est réémis à chaque étape et un modèle choisit moins bien dans une longue liste.
- Un agent qui **lit du contenu tiers en volume** (historique de canal, journal, pièce jointe, page) ne porte **aucune écriture externe**. La conjonction *lecture agrégée + écriture externe* est refusée au démarrage par la factory — c'est le canal d'exfiltration type d'une injection.
- Un besoin à cheval (« résume ce canal et envoie-le par email ») est une **chaîne** : le code découpe en **5 étapes max**, chaque étape tourne sur l'agent qui a l'outil, le code passe le résultat d'une étape à la suivante, la cible de l'écriture finale est fixée par le code.
- Un agent est **déclaré une seule fois** avec ses outils ; la liste du prompt et celle du routage en dérivent.

**Routage, en code, dans cet ordre** : mots d'échappement explicites → agent du fil s'il a servi il y a moins de 60 min → thème de la demande associé aux capacités des agents → agent par défaut. *Pourquoi pas le modèle* : un appel de plus par message pour un résultat non reproductible.

**Bornes d'un run** : 8 étapes et 60 s par défaut ; un agent qui en demande plus le démontre par les mesures d'évaluation et le déclare dans sa définition. Une coupure par borne est journalisée et produit une réponse écrite par le code.

**Déclaration d'un outil** : schéma d'entrée Zod, effet (`read` / `write-internal` / `write-external`), approbation requise ou non, droit requis. Tout outil `write-external` exige une approbation ; un **test de contrat** vérifie chaque déclaration.

**Conception d'un outil** (8 règles) :
1. Aucun identifiant demandé au modèle quand le serveur peut le résoudre (dernier document, rang dans un lot, ressource nommée).
2. Les interdits sont dans le schéma (`z.enum` de ce qui est permis), aucun champ secret ; un mot de passe est généré par l'outil et jamais renvoyé.
3. Un outil par action, générique sur le type de ressource ; un champ optionnel plutôt qu'un outil de plus.
4. Résultat borné quel que soit le nombre de lignes (listes paginées, journaux tronqués, fichiers plafonnés à 64 Kio).
5. Un résultat dit ce qu'il ne prouve pas (`reachable`, `complete`) ; injoignable = inconnu, jamais sain.
6. Un outil qui écrit vérifie qui demande **avant toute lecture** ; un refus ne révèle pas si la cible existe.
7. Aucun outil pour exécuter du code, lire un fichier arbitraire ou naviguer librement.
8. Le premier argument d'un outil mutant est celui que l'approbateur lit en premier sur la carte.

**Approbation** : le run est **suspendu avant l'exécution**, son état persisté (il reprend même après redémarrage). Demandée à une personne **qui a le droit sur la cible**, jamais à un expéditeur externe : carte interactive Slack ou file de validation dans `web`. Le clic est audité après vérification de sa signature. **Refus final pendant 10 min** pour la même signature `outil|cible|ressource` : pas de nouvelle carte, l'outil lève une erreur que le modèle lit (†  évite qu'un modèle insiste jusqu'à obtenir un « oui » par lassitude).

---

## 5. Modèles de langage

Tous les appels passent par **une seule chaîne de repli**, dans `agent`, configurée par variables (changer de modèle = zéro code).

- **Ordre** : **Gate** (passerelle interne compatible OpenAI) → fournisseur payant compatible OpenAI → fournisseur gratuit en dernier recours. Un maillon n'existe que si sa clé est présente. *Pourquoi* : un fournisseur unique coupe le produit au premier quota épuisé ; la passerelle centralise coûts et quotas.
- **Un seul module** (`packages/llm`) sert conversation, classification, mémoire et embeddings. Aucun appel ne le contourne, **y compris celui qui condense la mémoire** — sinon des extraits de conversation partent chez un fournisseur que personne n'a choisi.
- **Le repli classe l'erreur avant de basculer :**

| Erreur | Décision |
|---|---|
| 429 avec `Retry-After` ≤ 3 s | Réessayer sur le même maillon |
| Quota épuisé, 5xx, délai dépassé | Basculer ; disjoncteur 10 min sur ce maillon |
| 401 / 403 | Basculer ; disjoncteur 5 min ; **alerte** (clé ou config cassée) |
| 400 / 404 / 413 | Échouer **sans** basculer (le suivant refuserait la même requête) |
| Erreur en plein flux | Remonter (rejouer dupliquerait texte et appels d'outils) |

- **Capacités par maillon** : chacun déclare ce qu'il fournit (appels d'outils, sortie JSON, `logprobs`) ; un appel saute ceux qui n'ont pas la capacité exigée.
- **Certitude d'une classification** : lue dans les **`logprobs`** des jetons du libellé choisi. Seuil de revue **0,8**, recalé sur le jeu étiqueté. Sans `logprobs` disponibles → la classification part en revue. *Pourquoi pas une certitude déclarée par le modèle* : un nombre écrit par le modèle n'est pas calibré.
- **Coût** : se compte en étapes plus qu'en taille de prompt — préfixe stable en tête (prompt puis outils) pour le cache, outils qui résolvent en un appel, cas simples sans modèle.
- **Traçabilité** : maillon réellement servi journalisé à chaque appel (fournisseur, modèle, jetons, jetons en cache, latence).
- **Embeddings** : modèle choisi par variable, dimension fixée dans le schéma ; changer de modèle impose de réindexer par une migration de données explicite.

---

## 6. Mémoire et rétention

La mémoire garde **ce qui a été dit**, jamais un état que l'agent peut relire. Rien ne passe d'un fil à l'autre sans décision explicite.

| Niveau | Contenu | Où | Durée |
|---|---|---|---|
| Fil | Messages, appels et résultats d'outils | Mémoire Mastra, schéma `mastra` | Purgé après **30 jours** sans activité |
| Condensé | Observations produites quand le fil dépasse un seuil de jetons ; remplacent l'historique brut | Mémoire observationnelle Mastra | La vie du fil |
| Faits durables | Entités métier, faits épinglés à la demande (**5 max par personne**) | Tables métier, schéma `app` | Selon la rétention de la table |

**Ce qui entre dans le contexte** : prompt, outils visibles, condensé, derniers messages du fil **dans une fenêtre en jetons** (pas en nombre de messages — dix messages peuvent peser cent jetons ou cent mille), faits épinglés du demandeur, puis le message.

**Jamais mémorisé** : l'état du monde (statut, état d'un service, solde — un outil le relit à chaque question ; un agent qui « se souvient » répond faux dès que ça change) ; un refus d'approbation (il vit en base, où le code le fait respecter) ; un secret.

**Rétention** : chaque table contenant une donnée personnelle déclare sa durée, appliquée par une tâche quotidienne. Une personne peut demander l'effacement de ce qui la concerne. Une personne **sans compte** (candidat, client du widget) voit ses données expirer **sans condition après 90 jours** — *une rétention qu'il faut penser à activer n'est jamais activée*.

---

## 7. Base de données

**PostgreSQL 18 + pgvector**, service de base Dokploy **hors du compose** : une instance par environnement, **une base par agent, un rôle par service**.

- *Pourquoi hors du compose* : le compose est redéployé à chaque version ; la base a un autre cycle de vie (sauvegardes, mises à jour majeures, volume) ; une erreur de déploiement ne doit pas pouvoir toucher les données.
- *Pourquoi PostgreSQL pour tout* : file, données métier, mémoire, vecteurs, audit et traces dans un seul moteur, avec des transactions entre eux ; un moteur de plus = une chose de plus à sauvegarder, surveiller, sécuriser.

| Rôle | Utilisé par | Droits |
|---|---|---|
| `migrator` | `migrate` seul | Propriétaire des schémas, seul à modifier la structure |
| `server` | `server` | Messages, conversations, file, contacts ; rien dans `mastra` |
| `agent` | `agent` | Tables métier utiles aux outils + schéma `mastra` ; ni comptes, ni sessions, ni file |
| `web` | `web` | Tables métier, comptes, sessions, revue ; lecture de l'audit |

- **Audit et historique en ajout seul** : `INSERT` et `SELECT` pour tous, un **déclencheur refuse toute modification/suppression**. Une écriture d'audit qui échoue ne fait pas échouer l'action déjà faite : elle lève une alerte.
- Schéma `app` = données métier par feature ; schéma `mastra` = stockage du framework (fils, runs suspendus, traces).
- **Migrations** : Drizzle Kit en SQL, commitées, relues en revue. Appliquées par `migrate`, qui termine avant `server`/`agent`/`web` et initialise aussi `mastra` (le rôle `agent` ne peut pas créer de table). Règle **expand / contract** : une migration ne casse jamais la version en cours ; on ajoute (colonne nullable, table), on déploie, on remplit, on retire dans une version suivante → on peut revenir à l'image précédente sans toucher à la base.
- **Sauvegardes** : quotidienne de chaque base vers stockage compatible S3, conservée 14 jours ; **restauration rejouée chaque mois en préproduction** — *une sauvegarde jamais restaurée n'est pas une sauvegarde*.
- **Dev et CI** : `compose.dev.yaml` lance PostgreSQL (même image pgvector) et le même service `migrate` ; tests d'intégration sur cette vraie base, **aucun repli SQLite**.

---

## 8. Sécurité et secrets

Cinq couches, de la plus fiable à la moins fiable (les quatre premières en code ou infra, le prompt en dernier) :
1. **Isolation** — l'agent dans son conteneur, sans port publié, joignable par `server` seul avec un jeton comparé en temps constant. Aucun outil ne lance de code, ne lit de fichier arbitraire, ne navigue librement.
2. **Autorisation en code** — un droit se lit dans une source d'autorité (rôle d'un membre dans l'annuaire du workspace, ou compte de l'équipe), **jamais** dans un champ que la personne déclare (titre de profil, domaine d'email). Règle écrite une fois, appelée par chaque outil avant toute lecture. Contexte forgé = refusé, pas assaini.
3. **Approbation humaine** avant toute écriture externe, refus final rendu par le code.
4. **Garde-fous d'entrée et de sortie** — entrée : contenu tiers encadré par un délimiteur à marqueur de session, caractères Unicode invisibles retirés, normalisation NFKC, homoglyphes neutralisés, détection par expressions régulières (et **non** par un modèle). Sortie : secrets caviardés, liens hors liste blanche retirés, contenu des documents filtré au rendu et à la persistance.
5. **Prompt** — explique au modèle ce que le code refusera et pourquoi ; aucune garantie.

**Expéditeurs** : vérifié = ne voit que ses données et celles de ses projets ; inconnu = peut seulement déposer un message (qui part en revue). Widget limité en débit, nombre et taille de fichiers (5 Mio au total), identité utilisateur signée par l'application intégrante.

**Secrets** : chaque service ne reçoit que les siens, dans son environnement Dokploy (`server` : jetons des canaux ; `agent` : clés modèles et outils ; `web` : secret de session). Rien dans le dépôt ni l'image. La config métier porte le **nom** d'un secret, jamais sa valeur ; l'outil résout au moment de l'appel (`/run/secrets/<nom>` puis variable `<NOM>`). Le modèle ne voit jamais une valeur ; un secret propre au service ne peut pas servir de secret de cible ; une référence liée à un hôte ne change pas d'hôte. *Pas de coffre-fort dédié* : la séparation par service + résolution par nom donne déjà la garantie ; un coffre ajouterait un service critique à opérer sans garantie de plus à cette taille.

**Surfaces HTTP** : routes internes et d'administration **fermées par défaut** (503 sans leur jeton configuré). Routes Mastra qui exécutent un outil ou exposent les instructions d'un agent **désactivées**. En-têtes de sécurité standard sur toute réponse.

---

## 9. Déploiement et exploitation

- Chaque agent = une application **Docker Compose** sur Dokploy, 4 services. Dockerfile multi-étapes par application, image finale sans outils de build ni source TypeScript.
- **Images construites par la CI** (GitHub Actions) à chaque fusion sur `main`, étiquetées par **SHA de commit**, poussées sur **GHCR**. *Pourquoi pas de build sur le serveur* : il consomme les ressources de production et ne produit pas deux fois la même image.
- **Préproduction** déploie automatiquement la nouvelle étiquette ; **production** déploie **la même étiquette**, par action manuelle. **Retour arrière = redéployer l'étiquette précédente** (rendu toujours possible par expand/contract).
- **Environnements** : préprod et prod ont chacune leur PostgreSQL, **leur app Slack**, leurs clés et secrets ; rien de partagé.
- **Slack en Socket Mode** : `server` ouvre lui-même la connexion sortante ; aucune route publique ; les interactions (cartes d'approbation) passent par la même connexion. *Pourquoi* : sur un processus permanent, c'est la plus petite surface d'attaque, sans délai de 3 s à tenir sur une requête entrante.
- **`/health`** = le processus répond. **`/ready`** = vérifie la base, la joignabilité de `agent`, au moins un maillon de modèle disponible, chaque canal configuré. Le healthcheck Docker s'appuie sur `/ready` ; `server` ne démarre qu'une fois `agent` prêt.
- **Tâches planifiées** (rappels, purges de rétention, sonde de la chaîne de modèles) **dans `server`** : table de tâches, **un tic par minute**, prise atomique ; deux instances ne prennent jamais la même tâche. *Pourquoi pas un cron externe* : le processus est permanent et la tâche garde son historique en base.
- Chaque conteneur a des limites mémoire/CPU. `agent` **limite le nombre de runs simultanés** ; au-delà les tâches attendent dans la file au lieu d'échouer contre les quotas des fournisseurs.

---

## 10. Observabilité

Chaque décision est retrouvable après coup ; **aucun journal ne contient le texte d'un message ni une valeur de secret**.

| Signal | Contenu | Où |
|---|---|---|
| Journaux | Une ligne JSON par événement (connexion canal, échec, coupure par borne, bascule de modèle) ; jamais texte de message, entrées d'outils, donnée perso en clair, valeur de clé | Sortie standard, niveau `LOG_LEVEL` |
| Historique de décision | Par demande : classification, agent, modèle servi, **version du prompt**, certitude, raison d'une revue | Table d'événements en ajout seul |
| Audit | Toute action mutante (réussie, échouée, refusée) avec son approbateur | Table d'audit en ajout seul |
| Appels de modèle | Fournisseur, modèle, jetons, jetons en cache, latence, erreur | Table `model_calls` |
| Traces | Chaque run : étapes, outils, durées, filtre des données sensibles, échantillonnage réglable | Schéma `mastra`, export hors site désactivé |

**Tableau de bord** (`web`, derrière connexion) : volumes, revues en attente, coûts et taux de cache, bascules de modèle, refus d'approbation, résultats des campagnes d'évaluation. Une mesure sans source affiche **pourquoi elle manque**, jamais zéro.
**Alertes** sur : maillon en disjoncteur, file qui grossit, tâche reprise après expiration de bail, écriture d'audit en échec, `/ready` en échec.

---

## 11. Code et qualité

**Monorepo pnpm par agent.**
```
agent-<nom>/
├── apps/  server/ (un dossier par canal, pipeline, routage, contrôle de sortie, tâches)
│          agent/  (agents, outils, prompts/vN.md + CHANGELOG.md, routes du protocole)
│          web/    (revue, administration, tableau de bord)
├── packages/ core/src/<feature>/{domain,application,infrastructure}, protocol/ (contrat server↔agent, Zod), db/ (Drizzle + migrations)
│             llm/ (chaîne de modèles, capacités, journal des appels)
├── evals/ (scénarios étiquetés et adversariaux)   ├── docs/adr/   ├── compose.yaml, compose.dev.yaml
```

**Règles de structure**
- Domaine ne dépend de rien ; application dépend du domaine ; infrastructure implémente les ports. Les applications dépendent des paquets, jamais l'inverse. *Découpage par feature* : une évolution métier touche un dossier, pas cinq.
- Composants Mastra produits par des **factories** qui reçoivent leurs dépendances ; chaque application s'assemble en **un seul endroit** (`main.ts`).
- Un **test d'architecture** verrouille ces dépendances. Un **cliquet structurel** borne la taille : 100 lignes et 5 fonctions par fichier, 20 lignes par fonction, 10 fichiers par dossier ; l'existant est toléré, rien ne peut s'aggraver.
- Config lue et validée avec Zod au démarrage ; variable invalide = arrêt en la nommant ; un canal ne démarre que si sa config est complète ; fichier de prompt absent = arrêt.
- **Ajouter un canal** = un dossier dans `apps/server` qui stocke chaque message avec son identifiant externe, décide la vérification de l'expéditeur d'après ce que le canal prouve, confie le reste au pipeline commun ; agent, outils et cœur ne changent pas. **Ajouter un agent métier** = une définition dans `apps/agent` (outils, prompt, bornes) + ses mots de routage ; la factory refuse une combinaison d'outils interdite.

**Pile** : TypeScript, Node.js 26 LTS, pnpm · Mastra + appels de modèle par l'AI SDK · Hono · Bolt (Slack, Socket Mode) · imapflow (IMAP IDLE, lecture) + nodemailer (envoi) · PostgreSQL 18 + pgvector, Drizzle ORM + Kit · Zod 4 · Vitest · oxlint + Prettier.
*(Le document ne justifie pas ces choix de pile. † Raisons plausibles, à présenter comme telles : une pile unique entre projets ; Zod 4 imposé par `@mastra/memory`, supposé nécessaire à ce jour ; oxlint pour la vitesse.)*

**Vérifications**

| Outil | Vérifie | Quand |
|---|---|---|
| Tests unitaires + test d'architecture | Domaine, règles, dépendances | Chaque PR |
| Suites de contrat partagées | Doublures en mémoire et vraies implémentations d'un port se comportent pareil | Chaque PR |
| Tests de contrat de sécurité | Tout outil `write-external` exige une approbation ; aucun `child_process` ; aucune combinaison d'outils interdite ; liste blanche complète | Chaque PR |
| Tests d'intégration | Pipeline, file, rôles, sur vraie base PostgreSQL | Chaque PR |
| **Campagne d'évaluation** | Scénarios étiquetés notés par règles (outil appelé, ordre, interdits) et par un juge ; scénarios **adversariaux** (injection dans un contenu tiers, action destructrice non nommée, nouvelle demande après un refus) | **Toute PR touchant un prompt, un outil ou la config des modèles** |
| Cliquet, format, lint, types | Rien ne s'aggrave | Chaque PR |

**Prompts** : un fichier par version, une entrée de journal par version. Version active choisie **par variable, après une campagne** ; **empreinte SHA-256** du prompt chargé journalisée avec chaque décision. 3 à 5 passages par scénario ; on compare des **campagnes entières**, jamais un scénario isolé (†  un modèle est non déterministe : un scénario seul est du bruit).

**Décisions** : chaque choix structurant = un **ADR** dans `docs/adr/`, jamais réécrit (un nouvel ADR remplace l'ancien). **Un écart à ce document est un ADR.**

---

## 12. Réponses rapides aux questions probables

- **Pourquoi trois processus ?** Séparer le texte hostile + l'exposition Internet (`server`) des clés des modèles et outils (`agent`) ; isoler les pannes ; rendre le framework remplaçable. Coût : quelques ms + un protocole à 3 routes.
- **Pourquoi Socket Mode ?** Connexion sortante, aucune route publique, pas de délai de 3 s. (†  Contrepartie connue : exclusif avec une URL HTTP de requête, et suppose un processus permanent.)
- **Pourquoi PostgreSQL plutôt que Redis ou un broker ?** Message stocké et tâche créés dans la même transaction ; un seul moteur à sauvegarder/sécuriser ; volume très inférieur aux limites.
- **Pourquoi `/classify` avec `logprobs` ?** Un nombre déclaré par le modèle n'est pas calibré ; la probabilité des jetons du libellé l'est (après recalage du seuil 0,8 sur le jeu étiqueté). Sans `logprobs` → revue humaine.
- **Pourquoi le code route et pas le modèle ?** Un appel de plus par message, résultat non reproductible.
- **Que se passe-t-il si le modèle dit « c'est fait » sans l'avoir fait ?** La réconciliation fait/narré refuse la réponse ; une réécriture par l'agent ; sinon le code écrit la réponse.
- **Quelles actions demandent une approbation ?** Tout outil `write-external`, vérifié par un test de contrat. L'approbateur a le droit sur la cible ; un refus est final 10 min pour la même signature.
- **Qu'est-ce qui interdit l'exfiltration par injection ?** Un agent qui lit du contenu tiers en volume n'a aucune écriture externe (factory au démarrage) ; une chaîne en code relie lecture et écriture, avec la cible fixée par le code.
- **Que fait-on quand un fournisseur de modèle tombe ?** Chaîne Gate → payant → gratuit, erreur classée avant de basculer, disjoncteurs 10 min (quota/5xx) ou 5 min (401/403 + alerte), 400/404/413 sans bascule.
- **Que mémorise-t-on et combien de temps ?** Fil 30 j, condensé = vie du fil, faits durables selon la table (5 épinglés/personne). Jamais l'état du monde, un refus d'approbation ou un secret.
- **Comment restaure-t-on ?** Sauvegarde S3 quotidienne (14 j), restauration rejouée chaque mois en préprod ; retour arrière applicatif = redéployer l'étiquette précédente (expand/contract).
- **Comment ajoute-t-on un canal / un agent / un outil ?** Voir §11 et §4 : un dossier dans `apps/server` ; une définition dans `apps/agent` ; un outil déclaré avec effet, approbation, droit, schéma Zod + test de contrat.
- **Comment prouve-t-on qu'un changement de prompt n'a rien cassé ?** Campagne d'évaluation obligatoire par PR, version de prompt activée par variable après campagne, empreinte SHA-256 journalisée.

---

## 13. Valeurs chiffrées à retenir

| Valeur | Où |
|---|---|
| 8 principes | §1 |
| 4 services ; 3 routes de protocole | §2 |
| 10 étapes de traitement ; modèle aux étapes 5 et 7 | §3 |
| Retries : 1 min puis 5 min | §3 |
| ≤ 15 outils par agent ; chaîne ≤ 5 étapes | §4 |
| Collance du routage : 60 min | §4 |
| Run : 8 étapes, 60 s | §4 |
| Résultat d'outil : fichier ≤ 64 Kio | §4 |
| Refus d'approbation final : 10 min | §4 |
| Seuil de certitude : 0,8 | §5 |
| Disjoncteurs : 10 min (quota/5xx/délai), 5 min (401/403) ; `Retry-After` ≤ 3 s | §5 |
| Fil : 30 j ; faits épinglés : 5 max ; sans compte : 90 j | §6 |
| Sauvegarde : quotidienne, 14 j ; restauration : mensuelle | §7 |
| Widget : 5 Mio au total | §8 |
| Tâches : tic de 1 min | §9 |
| Fichier ≤ 100 lignes, ≤ 5 fonctions ; fonction ≤ 20 lignes ; dossier ≤ 10 fichiers | §11 |
| 3 à 5 passages par scénario d'évaluation | §11 |

*Les valeurs numériques sont celles du document ; il n'en justifie pas le choix (†  ce sont des défauts de départ, à ajuster par mesure).*
