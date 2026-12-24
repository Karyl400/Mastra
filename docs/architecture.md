# Architecture de Marcel (Kisso Onboarding)

> ⚠️ **Mise à jour 2026-12-24** : l'hébergement de référence est Dokploy (ADR-011). Depuis ce document ont été ajoutés : l'agent `documentReaderAgent` (lecture de documents, recherche par passages), l'agent `researchAgent` (recherche Internet via SearXNG), le cache sémantique, la réservation de créneaux par lien (`/reserver/<jeton>`), le tableau de bord de recrutement (`/dashboard/recruitment`, connexion par code email) et la feature `recruitment` étendue (créneaux, retours d'entretien, bilans). Les trois dernières fonctions optionnelles sont éteintes par défaut. Le `README.md` à la racine porte l'état courant ; ce fichier garde sa date de rédaction.

> État au 2026-12-11. Vue d'ensemble : ce qui est fait, comment, pourquoi, et ce qui a été écarté.
> Le détail du *pourquoi* de chaque feature vit dans `docs/conception/` ; les décisions datées dans
> `docs/adr/` (ADR-010 remplace les ADR 001–005). Les comptes ci-dessous se recalculent dans le code
> (`src/mastra/index.ts`, `src/shared/agent-capabilities.ts`, `ls src/features`).

## 1. Ce que c'est

Marcel est un assistant Slack qui accompagne les employés et le manager : accueil et complétion de profil,
questions sur l'équipe et les canaux, rappels, documents (PDF/DOCX), emails d'entretien à des candidats,
lecture de pièces jointes. Il s'appuie sur des agents Mastra (LLM + outils), mais **la plus grande part du
comportement est du code déterministe** : le modèle ne décide que ce que le code ne sait pas décider.

```
Slack ──HTTP signé──▶ Serveur Mastra (Hono) ──▶ Gestionnaire de messages
                                                   │  filtres, dédoublonnage, limites
                                                   ▼
                                    Réponses sans modèle (court-circuits) ──▶ Slack
                                                   │ sinon
                                                   ▼
                                  Routage ──▶ Agent + outils ──▶ Garde-fous de sortie ──▶ Slack
                                                   │
                                          Turso (LibSQL) · Email SMTP · Slack API
```

## 2. Flux d'un message, de bout en bout

1. **Réception.** Slack envoie `POST /slack/events` (signé HMAC). Il exige une réponse en moins de 3 s.
2. **Accusé de réception rapide.** Signature vérifiée, messages du bot ignorés, doublons écartés (clé en
   mémoire puis table partagée `slack_event_dedup`), limites de débit appliquées. Le traitement lourd part
   **en tâche de fond** après la réponse `200`.
3. **Contexte.** Identité du demandeur (nom assaini, niveau d'accès), date du jour, faits épinglés,
   historique récent du fil (fenêtre en tokens, TTL 60 min).
4. **Court-circuits.** Neuf cas textuels répondent sans aucun appel de modèle (salutation, pièce jointe,
   message vide, message trop long, détresse, « j'ai fini », demande d'effacement, « souviens-toi »,
   demande du formulaire de profil). Deux autres dépendent d'un état lu en base : la réponse « oui/non » à
   un email d'entretien en attente, et la réponse à une question du parcours d'accueil.
5. **Routage** vers un agent (section 4), éventuellement en **chaîne** de plusieurs intentions (jusqu'à 5).
6. **Exécution** : l'agent appelle ses outils (≤ 6 étapes, 40 s) ; un marqueur « Je regarde ça… » est posté
   aussitôt puis remplacé par la réponse.
7. **Contrôles de sortie** : retrait des marqueurs internes et des liens non autorisés, conversion en
   mrkdwn Slack, réconciliation « fait / narré » (une réponse qui prétend avoir agi sans appel d'outil est
   requalifiée), fait-check des emails.
8. **Persistance** : tour stocké (texte seulement), journal d'audit, signaux d'observabilité.

## 3. Structure du code

**Fait.** Architecture par feature (*screaming architecture*) : `src/features/<feature>/{domain,
application,infrastructure}`. Onze features : `attachment`, `conversation`, `dashboard`, `directory`,
`document`, `employee`, `knowledge`, `notification`, `observability`, `onboarding`, `recruitment`. Le
transverse (sécurité, LLM, logs, prédicats purs) est dans `src/shared/`.
**Règles.** Le domaine ne dépend de rien ; l'application dépend du domaine ; l'infrastructure implémente
les ports du domaine. Les composants Mastra sont produits par des **factories** qui reçoivent leurs
dépendances ; l'assemblage se fait **à un seul endroit**, `src/mastra/index.ts`. Un test d'architecture
(`tests/unit/quality/architecture.test.ts`) verrouille ces règles, y compris pour `src/shared/`.
**Pourquoi.** Tester chaque couche isolément ; garder le domaine hors du framework ; savoir où chercher.
**Qualité structurelle** (ADR-008) : 100 lignes et 5 fonctions par fichier, 20 lignes par fonction, 10
fichiers par dossier, tenus par un **cliquet** (`npm run structure`) : l'existant est toléré, rien ne peut
s'aggraver.

| Écarté | Raison |
| ------ | ------ |
| Architecture en couches globale (`src/agents`, `src/tools`, `src/workflows`) — l'ADR initial | Les concepts métier s'éparpillent ; une feature touche tous les dossiers |
| Dépôts Drizzle mockés à la main | Des doublures `in-memory-*` partagent la même suite de contrat que les vraies implémentations |

## 4. Agents, routage et orchestration

**Fait.** Cinq agents, chacun avec un périmètre étroit (câblage déclaré **une seule fois** dans
`src/shared/agent-capabilities.ts`) :

| Agent | Rôle | Outils |
| ----- | ---- | ------ |
| `onboardingOrchestrator` (défaut) | profils, parcours, documents, invitations | recherche de personne, profil, statut, `generateDocument`, `findExpertise`, `inviteToChannel` |
| `notificationAgent` | emails, rappels, historique | `sendNotification`, `scheduleReminder`, historique, recherche de personne |
| `knowledgeAgent` | questions sur l'équipe et les canaux | `searchKnowledge`, historique de canal, conversations, `listChannels`, `findExpertise` |
| `recruitmentAgent` | email d'entretien à un candidat | `scheduleCandidateInterview` seul |
| `documentReaderAgent` | lecture d'une pièce jointe | `readAttachment` seul |

**Routage** (`notification/domain/services/agent-routing.ts`), quatre temps dans cet ordre : mots d'**échappement**
symétriques (recrutement, rappel, conversation, création) → agent **collant** du fil si moins de 60 min →
**thématique** par capacités (un thème ne déloge un fil que si l'agent en cours n'a pas l'outil exigé) →
défaut orchestrateur. La liste des outils par agent *dérive* du câblage : déplacer un outil change le routage.
**Chaînes.** Une demande à plusieurs intentions (« résume ce canal puis envoie-le-moi ») est découpée en au
plus 5 étapes ; le résultat d'une étape est passé à la suivante par le code, pas par le modèle.
**Workflow.** Un seul, `employeeOnboardingWorkflow` (création de dossier, email de bienvenue, invitation) ;
son verdict (`completed | degraded | failed`) vit dans la charge utile, jamais dans `run.status`.

| Écarté | Raison |
| ------ | ------ |
| Un seul agent avec tous les outils | Les schémas réunis pèsent ≈ +80 % de tokens à *chaque* étape, et réunissent lecture agrégée + écriture externe (canal d'exfiltration) |
| Délégation entre agents par le modèle | Aucun mécanisme de passation n'existe ; l'inviter fait *narrer* une délégation qui n'a pas lieu |
| Routage par le modèle | Un appel de plus par message ; le code route de façon reproductible et testable |
| Quatre workflows Mastra (ADR initial) | Trois se déclaraient réussis sans entrée-sortie ; retirés le 2026-08-12 |
| Agent de questionnaire | Rien qu'un humain puisse remplir ; remplacé par un entretien conversationnel en code |
| Suivi de tâches | Aucun mécanisme ne les faisait avancer ; un suivi qui ne bouge jamais ment. Seul suivi : complétion du profil |

## 5. Outils

**Fait.** Seize outils, classés lecture ou écriture (`TOOL_EFFECTS`). Chaque agent reçoit une énumération
**dérivée** de son câblage (« tes seuls outils… ») ; les résultats d'outils sont **bornés** (taille
indépendante du nombre de lignes) car un résultat est réémis à chaque étape suivante.
**Principes.**
- **Le modèle ne fournit jamais ce que le code sait.** Canal, fil, identité du demandeur et droits
  descendent par le `requestContext` côté serveur, jamais par les paramètres que le modèle écrit.
- **Un identifiant n'est jamais demandé au modèle** (il peut l'inventer) : le serveur résout la cible
  (dernier document, rang 1..5 dans un lot).
- **Quarantaine** : l'agent de recrutement ne peut porter aucune lecture ; le lecteur de documents ne peut
  porter que `readAttachment` ; toute conjonction *lecture agrégée + écriture externe* est interdite et
  les fabriques lèvent au démarrage. Besoin légitime à cheval (« résume ce canal en PDF ») : **prêt de
  capacité** déclaré (`capability-loans.ts`), exécuté par le code sous la frontière d'accès.
- **Frontière d'écriture** : les outils qui écrivent vérifient *qui* demande avant toute lecture.

| Écarté | Raison |
| ------ | ------ |
| Prêter `getChannelHistory` à l'orchestrateur | Un seul agent lirait un canal privé *et* enverrait un fichier ; la vérification arriverait trop tard |
| Un outil de plus pour « corriger un document » | Un schéma de plus à chaque étape ; un champ optionnel suffit |
| Back-off générique par outil | La limite du dernier repli est en requêtes par minute : attendre ajoute de la latence sans changer l'issue |

## 6. Modèles de langage

**Fait.** Chaîne de repli à trois maillons dont l'**ordre est le contrat** : Groq `openai/gpt-oss-120b`,
puis Gemini `gemini-3.5-flash`, puis Mistral `ministral-8b-2512` (dernier recours, une reprise). Un maillon
n'existe que si sa clé est présente. Source unique : `src/shared/llm/model-fallback.ts`. Le maillon réellement
servi est journalisé (le journal de fin de run de Mastra l'attribuerait à tort au premier).
**Pourquoi.** Les quotas gratuits sont la contrainte dominante ; le coût se compte en **nombre d'étapes**
bien plus qu'en taille de prompt, d'où les défauts de schéma, les outils qui résolvent en un appel, et les
court-circuits sans modèle.

| Écarté | Raison |
| ------ | ------ |
| Un fournisseur unique | Un quota épuisé coupe le produit |
| `@mastra/memory` pour l'historique | Dépend de Zod 4 (projet épinglé en 3.25.76) et ne plafonne qu'en nombre de messages ; remplacé par `conversation` (fenêtre en tokens, texte seulement) |
| Trier les extraits de canaux par un LLM | Un appel de plus par consultation ; la saillance est calculée en code |

## 7. Données

**Fait.** Turso / LibSQL avec Drizzle ; schéma découpé en `schema-*.ts` (employés, annuaire Slack,
conversation, connaissance, documents, notifications, rappels, audit, limites de débit, recrutement,
pièces jointes). En test, repli sur un fichier local ; la base de production n'est jamais touchée.
Mémoire conversationnelle à TTL 60 min, faits épinglés hors TTL (5 maximum), archivage des messages (niveau 1)
et faits distillés par le code puis, pour le reste, par un passage de modèle par lots de 5 (niveau 2).
**Règles.** Le DDL de production est écrit en SQL rejouable (`scripts/ddl/`), appliqué **à la main, avec
accord explicite, avant le déploiement** de tout code qui nomme la colonne ou la table. Une rétention existe
pour chaque donnée personnelle : effacement à la demande (`forget`) et/ou **expiration inconditionnelle**
(ADR-007) quand la personne concernée n'a pas de compte (candidat).

| Écarté | Raison |
| ------ | ------ |
| SQLite local seul (ADR initial) | Aucun disque persistant en serverless |
| `drizzle-kit push` en production | Se bloque sur une base distante ; DDL exécuté directement |
| Migrations Drizzle générées | Désynchronisées du schéma ; la base est construite par DDL |
| Rétention opt-in par variable | Jamais posée en pratique, donc jamais appliquée ; remplacée par une expiration sans variable |
| Colonne de rôle sur `employees` | Le manager n'y a pas de ligne ; le sujet d'un droit est un *membre du workspace* (`slack_directory.role`) |

## 8. API et communication

**Fait.** Serveur Mastra sur Hono. Les routes personnalisées n'existent que si elles sont déclarées dans
`server.apiRoutes` : `/slack/events`, `/slack/interactions` (et leurs chemins internes), `/internal/reminders/
dispatch`, `/dashboard` + `/dashboard/metrics`, `/observability` + signaux, et la vidéo d'accueil. Le préfixe
`/api` est réservé à Mastra. Authentifications : signature HMAC (Slack), `CRON_SECRET` (cron),
`DASHBOARD_TOKEN` (tableaux de bord) — ces deux dernières **échouent fermées** (503 si non posées).
**Slack** : Events API en HTTP (abonnements : mentions, messages privés, arrivées ; les messages de canal sont à confirmer dans la console Slack) ; le
mode Socket est incompatible avec une URL HTTP. Aucun bouton sur le chemin nominal : les modales et boutons
ont été remplacés par des **échanges écrits** (« oui/non », « j'ai fini »), car un `trigger_id` expire en
3 s et une instance froide ne le tient pas.
**Email** : SMTP (nodemailer) primaire, Brevo en repli (ADR-006). **Pièces jointes** : 5 Mio au total.

| Écarté | Raison |
| ------ | ------ |
| Modales et boutons Slack | `views.open` après un démarrage à froid arrive avec un `trigger_id` périmé |
| Indicateur « en train d'écrire » natif | Réservé aux *assistant threads*, que l'app n'active pas ; un message d'attente remplacé est utilisé |
| Rafraîchir le marqueur d'attente | Une mise à jour en vol écraserait la réponse finale |
| Brevo ou Resend en primaire | Compte non activé / adaptateur supprimé |

## 9. Sécurité et autorisation

**Fait.** Défense en profondeur, du texte entrant à la sortie :
- **Entrée** : message encadré par un délimiteur à marqueur de session, détection d'injection, neutralisation
  des homoglyphes ; l'historique est passé en messages structurés non encadrés.
- **Sortie** : marqueurs internes retirés, liens hors liste blanche retirés, contenu des documents filtré
  *deux fois* (rendu et persistance) ; réponse textuelle jamais prescrite si le filtre la censure.
- **API** : garde de refus de l'exécution d'outils par HTTP, garde du `requestContext` (refus de toute clé
  `slack*` forgée), garde de masquage des instructions d'agents, en-têtes de sécurité.
- **Autorisation** : `full` ⇔ `slack_directory.role = 'manager'` ; tous les autres accèdent à leur propre
  dossier. Une règle écrite une fois (`mayTouchRecord`). Refus rendus avant toute lecture (pas d'oracle).
  Désigner un manager : `npm run role:set`. Tant qu'aucun manager n'est désigné, la frontière refuse de
  s'appliquer (sinon l'organisation entière serait rétrogradée).

| Écarté | Raison |
| ------ | ------ |
| Droit `full` par domaine d'email | Collectif, et l'adresse est éditée par son porteur |
| Droit dérivé du titre Slack | Champ déclaratif : s'obtiendrait en le déclarant |
| Assainir en silence un contexte forgé | Un succès partiel masquerait une tentative d'usurpation ; on refuse |
| Consignes au modèle pour les garanties | Une consigne est probable ; la garantie est dans le code et vérifiée par test |

## 10. Rappels, tâches planifiées

**Fait.** Un **cron quotidien** appelle `/internal/reminders/dispatch` : remise des rappels échus (sans
appel de modèle), purges de rétention, sonde de la chaîne de modèles, passage du second rideau de
connaissance. La prise d'un rappel est une écriture atomique qui rend un nombre de lignes : deux exécutions
simultanées ne le remettent pas deux fois ; une prise abandonnée est reprise après 6 h. Les jours se
comparent en **jours locaux**.
**Pourquoi un cron.** Sans serveur permanent, rien ne s'exécute entre deux requêtes ; un rappel qu'il faut
penser à redemander n'en est pas un. La précision est à la journée (plan Hobby : une exécution par jour).

## 11. Déploiement

**Fait.** Deux cibles pour un même code, choisies par `DEPLOY_TARGET` (ADR-011) :
- **Dokploy (actuel pour Slack)** : image Docker en deux étages, processus Node permanent sur le port 4111,
  `public/` copié dans l'image, vidéo d'accueil servie par une route applicative avec plages d'octets.
  Déploiement : `application.deploy` (reclone le dépôt) ; `redeploy` seul ne récupère pas de nouveaux commits.
- **Vercel** : fonction serverless, **portier d'ACK** sans dépendance devant les deux endpoints Slack
  (démarrage à froid > 3 s), bundle élagué par atteignabilité, cron Vercel. Reste à désactiver.
**Pourquoi.** Maîtriser l'hébergement. Sur un processus permanent, le portier n'a plus d'objet.

## 12. Observabilité

**Fait.** Journal d'audit en base (`AGENT_RUN` : maillon servi, outils, étapes, tokens), page
`/observability` (plus de 60 signaux filtrés côté serveur) et `/dashboard` (32 métriques). Principe central :
**une mesure sans source n'affiche pas zéro**, elle dit pourquoi elle est absente. Logs masquant les données
personnelles ; jamais de valeur de clé.

## 13. Ce qui n'est pas fait

- **Multi-canal** (Teams, Telegram…) : parqué par décision du 2026-12 ; l'adaptation passerait par les ports
  de notification déjà isolés.
- **RAG sur pièces jointes** : spécification écrite (`docs/superpowers/specs/2026-12-04-rag-pieces-jointes-design.md`), non planifiée.
