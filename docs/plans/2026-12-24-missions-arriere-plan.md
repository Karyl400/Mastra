# Plan — missions en arrière-plan (lot 1 de l'assistant proactif)

Statut : **proposé, non validé, rien d'implémenté.**

## Objectif

Une personne demande une tâche longue (« fais une veille sur X », « compare ces trois offres »). Marcel répond tout de suite « je m'en occupe », travaille en tâche de fond, puis poste le résultat dans le fil d'origine. La personne peut demander l'état ou annuler.

## Ce que ça change pour l'utilisateur

1. « Prépare-moi une synthèse sur … » → réponse immédiate : « C'est lancé, je te préviens ici. »
2. « Où en est ma mission ? » → statut (en attente / en cours / terminée / échouée / annulée).
3. « Annule ma mission » → arrêt propre.
4. À la fin : le résultat arrive dans le même fil, avec une mention de la personne.

## Conception

**Hébergement.** Dokploy fait tourner un processus Node durable (pas du serverless) : l'exécuteur peut vivre dans le processus, sans cron externe. Un balayage au démarrage reprend les missions restées « en cours » après un redémarrage.

**Nouvelle feature `mission`** (3 couches, comme les autres) :
- `domain` : entité `Mission` (id, demandeur, canal, fil, objectif, statut, résultat, erreur, dates), port `MissionRepository`, règles de transition de statut (pure, testée).
- `application` : outil `startMission` (le modèle ne fournit que l'objectif en texte), outil `missionStatus`, outil `cancelMission`, service `MissionExecutor`.
- `infrastructure` : dépôt Drizzle + doublure in-memory (même suite de contrat sur les deux), livraison Slack dans le fil d'origine.

**Table `missions`** (DDL dans `scripts/ddl/missions.sql`, à appliquer **avant** le déploiement, avec ton accord) : id, requester_user_id, channel, thread_ts, goal, status, result, error, created_at, started_at, finished_at, cancel_requested.

**Exécuteur.**
- File en mémoire + table comme source de vérité. Prise atomique (`UPDATE … WHERE status='queued'`, on lit le nombre de lignes touchées), comme pour les rappels.
- Concurrence plafonnée (2 missions en parallèle au départ), 1 mission active par personne.
- Délai maximal par mission (10 min au départ) ; au-delà : statut « échouée », message clair.
- Annulation coopérative : drapeau `cancel_requested` relu entre les étapes.
- Reprise : au démarrage, les missions `running` depuis plus que le délai maximal passent en `failed` avec un message honnête (pas de relance silencieuse qui doublerait des effets).

**Ce que la mission peut faire au lot 1 : lecture seule.** Recherche web (agent `researchAgent` existant), base de connaissances. Aucune écriture externe (pas d'email, pas de message à un tiers). Les écritures viendront avec un mécanisme d'approbation, au lot 3.

**Résultat.** Texte passé par le même assainissement que les réponses d'agent (marqueurs internes, liens hors liste blanche), puis posté dans le fil. Texte long : découpé ou livré en document.

**Routage.** Mot-clé explicite (« en arrière-plan », « préviens-moi quand », « mission ») → agent d'orchestration de missions. Pas d'embedding au départ.

## Garde-fous

- Le demandeur est celui du contexte Slack, jamais une valeur donnée par le modèle.
- Le statut et l'annulation ne concernent que les missions de la personne (le manager voit tout).
- Quota : au plus 3 missions par personne et par jour au départ.
- Journal d'audit : création, démarrage, fin, annulation.
- Le contenu d'une mission n'est pas écrit dans les logs.

## Découpage en étapes (un commit chacune, tests verts)

1. Domaine : entité, transitions, port + tests.
2. Dépôts (Drizzle + in-memory) + suite de contrat + DDL (non appliqué).
3. Exécuteur (prise atomique, concurrence, délai, annulation, reprise) + tests avec horloge simulée.
4. Outils `startMission` / `missionStatus` / `cancelMission` + câblage agent + routage par mot-clé.
5. Livraison Slack dans le fil + page `docs/conception/mission.md`.
6. Contrôles complets, puis (avec ton accord) DDL, push, déploiement, essai avec une adresse fictive.

## Ensuite

- Lot 2 : sous-agents en parallèle (recherche web sur plusieurs axes, puis synthèse).
- Lot 3 : premier connecteur par utilisateur (agenda Google en lecture), puis écritures avec approbation.
- Lot 4 : veilles planifiées. Lien avec le lot D (connecteurs) : le lot 3 réutilise `docs/plans/2026-12-19-connecteurs.md`.

## Points à trancher

- Plafond quotidien (3) et délai maximal (10 min) : ces valeurs te conviennent-elles ?
- Le manager voit-il les missions de tous ?
- Lecture seule au lot 1 : d'accord pour repousser toute écriture externe ?
