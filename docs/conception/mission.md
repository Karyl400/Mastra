# Missions en arrière-plan

Éteintes tant que `MISSIONS=on` n'est pas posée. La table `missions` doit exister avant
(`scripts/ddl/missions.sql`). Plan : `docs/plans/2026-12-24-missions-arriere-plan.md`.

## `features/mission/domain/services/mission-policy.ts`

**Avant `export function admitMission(`**

Les bornes décidées avec le propriétaire : 3 missions par jour et par personne, une seule active à
la fois, 10 minutes au plus, 2 missions en parallèle sur l'instance, un objectif de 5 à 500
caractères. L'admission est une fonction pure qui rend la raison du refus, jamais une exception :
le modèle doit pouvoir la répéter en une phrase.

## `features/mission/application/services/run-mission.ts`

**Avant `export async function runMission(`**

Une mission se termine toujours : la clôture en base passe avant la notification, et la personne
n'est prévenue que si la clôture a réussi. Le détail d'une erreur ne sort jamais vers Slack, seul
un message générique est écrit. Sans cela une mission annulée pendant son dernier pas pouvait être
annoncée « terminée ».

## `features/mission/application/services/mission-executor.ts`

**Avant `export class MissionExecutor {`**

La prise d'une mission est une écriture conditionnelle (`WHERE status = 'queued'`) dont on lit le
nombre de lignes touchées : deux instances ne lancent pas deux fois la même mission. Au démarrage,
les missions restées « en cours » d'un processus mort sont closes en échec plutôt que relancées.
Le premier lot ne fait que de la lecture (recherche web) : relancer ne coûterait rien, mais
afficher un résultat deux fois serait trompeur.

## `features/mission/application/tools/start-mission.ts`

**Avant `export function makeStartMission(`**

Réservé aux niveaux `full` et `recruiter`, car la mission s'appuie sur la recherche web, ellemême
limitée à ces niveaux. Le niveau d'accès du demandeur est copié dans la mission : l'exécuteur
travaille hors de la requête Slack et ne peut plus le relire.

## `features/mission/application/tools/mission-status.ts`

**Avant `export function makeMissionStatus(`**

Chacun voit ses propres missions ; le manager (niveau `full`) voit celles de tout le monde avec
`scope: 'all'`. Le niveau est lu dans le contexte serveur, jamais dans la demande du modèle.

## `shared/assistant/mission-trigger.ts`

**Avant `export const MISSION_PATTERN`**

Le routage est par mots-clés, sans embedding : « la mission du poste » ou « la veille de Noël »
ne doivent pas partir chez `missionAgent`. La liste est volontairement courte et fermée.
