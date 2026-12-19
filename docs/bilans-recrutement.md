# Bilans successifs — agent de recrutement

Un bilan par lot, le plus récent en bas. Chaque bilan dit ce qui a été fait, ce qui a été constaté en production, et ce qui reste ouvert.

## Bilan 1 — 2026-12-19 : pièce jointe Slack et pannes constatées en production

**Livré (commit `2d2d07e`, déployé sur Dokploy)**
- Une demande d'entretien accompagnée d'un fichier va au recrutement et non plus au lecteur de document.
- Le fichier choisi dans Slack (PDF, DOCX ou Markdown, 5 Mio au plus) est gardé par son identifiant avec la préparation. Il est téléchargé au « oui » seulement. S'il est illisible, rien ne part.
- Deux colonnes ajoutées à `pending_interview_email` en production (`attachment_file_id`, `attachment_name`), avant le déploiement.

**Constaté dans la conversation Slack du 2026-12-19 (journaux `audit_logs`)**

| Constat | Cause établie | Suite |
| --- | --- | --- |
| « Prépare un entretien pour Jean Dupont… » et « Génère un PDF de bienvenue » : « Je ne peux pas traiter ce message tel quel » | Groq refuse l'appel d'outil : `tool_use_failed`, `missing properties: 'reminder'`. Reproduit en direct, 4 essais sur 4. Gemini échoue ensuite (timeout de 40 s ou erreur 503) | Corrigé : les outils ne sont plus en mode strict (`optionalFieldsSafe: false` par défaut). Vérifié par la même reproduction : plus d'erreur |
| « Fais-moi le résumé de #engineering-chat » : « je n'ai pas accès » | Le fil restait chez l'orchestrateur, qui n'a pas l'outil de lecture de canal. Le score d'embedding était trop proche pour le déloger | Corrigé : un changement d'agent imposé par le câblage des outils est désormais prioritaire sur l'embedding. Test ajouté |
| « Déplace l'entretien de Jean Dupont » a déplacé celui de « Karyl » | Un entretien envoyé est retrouvé par l'adresse du candidat. Les deux candidats de l'essai partageaient la même adresse | Non corrigé, à dessein : en usage réel une adresse désigne une personne. Limite connue |
| Premier « oui » : « Je n'ai pas réussi à envoyer », second « oui » : envoyé | Non établie (panne passagère du serveur de mail probable) | À surveiller |

**Ouvert**
- Gemini est instable (timeouts, 503) : quand Groq échoue, le repli est lent ou inopérant.
- Les droits Slack de lecture de fichiers (`files:read`) et la réinstallation de l'application n'ont pas été constatés par un vrai téléchargement.
- Prochains lots : tableau de bord du recrutement, réservation de créneaux par lien, connecteurs (Drive, Agenda, autres), lien vers un agent d'écoute des entretiens.

**Rejoué en production après déploiement (commit `800dcde`)**
- « Prépare un entretien pour Jean Dupont… » : l'email s'affiche avec la question de confirmation ; « non » annule sans rien envoyer.
- Résumé de #engineering-chat : rendu, avec la couverture (« 6 messages sur 10 »).
- PDF de bienvenue : généré et envoyé.
- Suite complète : 311 fichiers, 3 773 tests verts ; typecheck, lint et structure sans écart.
