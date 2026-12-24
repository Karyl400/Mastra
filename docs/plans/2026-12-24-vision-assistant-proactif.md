# Vision : un assistant proactif, au-delà des RH

Demande du 2026-12-24 : le produit ne doit pas rester un outil RH. Il doit assister n'importe qui dans
des tâches de bureau courantes (pas des tâches sans rapport) : se connecter à des services, lancer des
sous-agents, travailler en arrière-plan et prévenir quand c'est fini. Consigne : aucune idée rejetée
à cause de la limite de tokens.

## Ce que montrent les recherches (sources secondaires, souvent des blogs d'éditeurs)

1. **Agents « ambiants »** (LangChain) : déclenchés par des événements, pas par un message. Trois
   formes d'interaction humaine : *prévenir*, *poser une question*, *faire relire* (approuver, modifier,
   commenter). Plus de 70 % des exécutions internes de LangChain viennent de plannings.
   https://blog.langchain.com/introducing-ambient-agents
2. **Remise du résultat dans le fil d'origine**, avec options de notification : fin de tâche, blocage,
   demande d'approbation (Apollo, PR Agno). Mode « digest » pour réduire le bruit.
   https://github.com/agno-agi/agno/pull/12353 · https://knowledge.apollo.io/hc/en-us/articles/22464817775117-Integrate-Slack-with-Apollo
3. **Agents de fond en bac à sable** (Cursor, Codex, Open-Inspect) : un travail long dans un
   environnement isolé, un résultat (branche, document) rendu dans Slack.
   https://flaviocopes.com/background-cloud-agents/ · https://fly.io/learn/background-coding-agents-pr-workflow/
4. **Connecteurs par personne** (Arcade, Composio) : jetons OAuth chiffrés, par utilisateur et par
   service, jamais visibles du modèle ; lien de consentement renvoyé au moment du besoin.
   https://composio.dev/blog/per-user-oauth-for-ai-agents
5. **MCP** pour brancher des services, **A2A** pour faire parler des agents entre eux ; l'orchestrateur
   ne doit connaître que la fiche de chaque spécialiste (une entrée de configuration par agent).
   Piège relevé : l'orchestrateur délègue, ne reçoit rien et répond avec ce qu'il avait.
   https://www.ibm.com/think/topics/agent2agent-protocol
6. **Mastra suspend/resume** : une exécution suspendue est sauvegardée en base, survit aux
   redéploiements, et se reprend depuis un point d'entrée HTTP, un événement ou un minuteur.
   https://mastra.ai/docs/workflows/suspend-and-resume

## Idées, sans filtre de coût

- **Missions en arrière-plan** : « surveille ce sujet / prépare ce dossier / compare ces offres et
  dis-moi quand c'est prêt ». Une table de missions, un exécuteur (cron ou file), un résultat posté
  dans le fil d'origine, état consultable (« où en est ma mission ? »), annulation.
- **Sous-agents en parallèle** : un orchestrateur découpe, plusieurs agents cherchent ou rédigent,
  un agent de synthèse recoupe. Chaque sous-agent a ses outils minimaux.
- **Connecteurs par personne** : Google (agenda, mail, Drive), GitHub, Notion, Jira, CRM. Lot D du
  plan connecteurs, avec coffre de jetons par utilisateur et lien de consentement à la demande.
- **Veilles et résumés planifiés** : revue du matin, digest hebdomadaire, alerte sur changement d'une
  page ou d'un document.
- **Préparer plutôt qu'exécuter** : l'assistant prépare un brouillon (mail, compte rendu, dossier) et
  demande approbation en un mot ; rien de sortant sans relecture.
- **Mémoire de travail** : suivi de ce que la personne a demandé, relances sur ses engagements.
- **Navigation et formulaires** : agent navigateur en bac à sable pour des démarches répétitives,
  avec capture d'écran de validation avant tout envoi.
- **Fichiers et données** : lire un tableur ou un PDF, produire un tableau de bord ou un rapport, le
  poster en pièce jointe.
- **Autres canaux** : e-mail entrant comme déclencheur, webhooks, pas seulement Slack.

## Garde-fous à garder (non liés aux tokens)

Autorisation par personne et par service, approbation avant tout envoi ou écriture externe, journal
d'audit de chaque mission, résultats des services traités comme des données et non des consignes,
frontière entre lecture agrégée et écriture externe (ADR et `outbound-tool-quarantine`).

## Ordre proposé

1. Socle des missions de fond (table, exécuteur, remise dans le fil, statut, annulation).
2. Sous-agents en parallèle sur ce socle, en commençant par la recherche web.
3. Premier connecteur réel par personne (Google agenda en lecture), puis écritures avec approbation.
4. Veilles planifiées.
