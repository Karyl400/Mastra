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

## Plan du lot B — tableau de bord du recrutement (à réaliser, pas encore commencé)

Principe repris du tableau de bord existant (`docs/conception/dashboard.md`) : chaque mesure déclare sa source ou dit pourquoi elle n'en a pas ; jamais un zéro sans mesure.

1. **Mesures dérivées de tables existantes** : entretiens envoyés et à venir (`sent_interviews`), invitations en attente (`pending_interview_email`), rappels (`reminders` du recrutement), candidats absents, avis recueillis (`recruitment_records`). Aucune table nouvelle.
2. **Mesures sans source, déclarées comme telles** : taux de réponse des candidats (aucune réponse n'est lue), délai de réponse, candidatures reçues (aucune réception par email n'existe).
3. **Une nouvelle famille « Recrutement »** dans le catalogue, même jeton d'accès `DASHBOARD_TOKEN`, même règle fail-closed, aucun contenu de message ni adresse de candidat affichée (nombres seulement).
4. **Tests** : le test du catalogue force source ou absence ; test de la requête sur la base libsql réelle.
5. **Vérification** : tableau de bord ouvert sur la production avec le vrai jeton, par l'utilisateur.

Lots suivants, dans l'ordre : C (créneaux réservables par lien, avec une page publique : risque de sécurité à concevoir d'abord), D (connecteurs Google Drive, Agenda et autres, avec confirmation avant toute action ; agent d'écoute des entretiens à définir avec l'utilisateur).

## Bilan 2 — 2026-12-19 : lot B, tableau de bord du recrutement

**Livré**
- Page `/dashboard/recruitment` et données `/dashboard/recruitment/metrics`, même jeton `DASHBOARD_TOKEN`, même règle fail-closed (503 sans jeton, 401 avec un faux). La page est une coquille sans donnée.
- 12 mesures dérivées de `sent_interview`, `pending_interview_email` et `interview_feedback` : entretiens à venir, dans 7 jours, invitations envoyées (30 j), en attente d'un « oui », recruteurs actifs, part avec rappel demandé et rappels partis, part avec événement Agenda, avis recueillis et refusés, postes les plus recrutés, entretiens par jour sur 14 jours (graphique en barres).
- 4 mesures déclarées sans source, avec la raison et ce qu'il faudrait : candidatures reçues, confirmations de présence des candidats, candidats absents, créneaux réservés.
- Aucun nom ni adresse de candidat n'est envoyé au navigateur : seulement des nombres, et les postes échappés.
- Une base vide ou une table illisible affiche « rien encore » ou « table illisible », jamais 0 %.

**Vérification** : tests de la requête sur une vraie base libsql (comptes, table manquante, base vide, catalogue), 311+ fichiers de tests, typecheck, lint, structure.

**Ouvert**
- À ouvrir par toi avec le jeton : le rendu visuel réel n'a pas été regardé dans un navigateur.
- Aucun lien depuis l'ancien tableau de bord vers celui-ci (l'ancienne page est déjà hors limites de structure, y ajouter une ligne aurait aggravé le cliquet).

**Vérifié en production (commit `c2833ed`)** : la page répond 200, les mesures sans jeton répondent 401, avec le vrai jeton elles rendent les 16 mesures (3 invitations sur 30 jours, 2 entretiens à venir, 4 mesures déclarées sans source). Le déploiement a mis plus d'une minute à répondre sur les nouvelles routes.

## Bilan 3 — 2026-12-19 : lots C et D, conçus mais non codés

- `docs/plans/2026-12-19-reservation-creneaux.md` : réservation par lien (jeton haché à usage unique, prise atomique du créneau, aucune donnée de candidat sur la page, limite de débit, « oui » du recruteur avant l'envoi du lien). Trois décisions à prendre : domaine public du lien, règle un candidat par créneau, durée de validité.
- `docs/plans/2026-12-19-connecteurs.md` : règle commune des connecteurs (port, adaptateur inactif sans identifiants, « oui » avant toute action, champs fermés, journal), Google Drive sous accord de Nazer avec un dossier racine unique, pas de connecteur générique, agent d'écoute à définir.
- Pourquoi pas codés : le lot C ouvre la première page publique du produit et touche au circuit de confirmation et à trois tables nouvelles ; le lot D dépend d'identifiants et d'accords que seule la personne concernée peut donner.

## Bilan 4 — 2026-12-20 : lot C, réservation de créneaux par lien

- Fait : outil `offerInterviewSlots`, page publique `/reserver/<jeton>`, trois tables (`interview_offer`, `interview_slot`, `interview_offer_token`), un candidat par créneau, lien valable 7 jours et à usage unique.
- Vérifié en local : typecheck 0 erreur, lint 0 warning, cliquet de structure 0 aggravé, 27 tests nouveaux dont la réservation concurrente contre une vraie base libsql (un seul des deux candidats réussit, le lien du perdant est rendu).
- DDL appliquée en production le 2026-12-20, relue par PRAGMA, avant le déploiement.
- À confirmer par toi : le domaine du lien (`PUBLIC_BASE_URL`, défaut `https://marcel.zero.labs.kisso.app`).
- Suite : l'agent d'écoute (transcription fournie par le recruteur, bilan du candidat). Un plan d'abord, avec consentement du candidat et durée de conservation.
- Vérifié en production (commit `72ead53`) : la page répond 200, un faux jeton donne 404 sur la lecture des créneaux, la demande Slack « propose deux créneaux » poste bien le lien et les deux créneaux, la lecture des créneaux avec ce lien rend 200, et un corps invalide donne 400 sans consommer le lien. Non testé : une vraie réservation (elle écrit à l'adresse saisie).

## Essais sur le vrai modèle, production, 2026-12-20 (adresse fictive en example.com, aucun "oui")
| Demande | Réponse de l'agent | Verdict |
| --- | --- | --- |
| Préparer une invitation (21 déc. 2030, 10h) | « Tu veux que j'envoie l'invitation ? » | OK, rien n'est parti |
| Même demande, date passée (1er janv. 2020) | « Cette date est déjà passée… propose une nouvelle date » | OK |
| Annuler l'entretien d'une adresse inconnue | Demande confirmation avant de chercher l'entretien ; « non » → « pas annulé » | OK, mais il ne dit pas d'emblée qu'aucun entretien n'existe |
| Proposer des créneaux par lien | Demande les créneaux (date et heure) ; « non » → abandon propre | OK |
| Second « non » consécutif | « l'entretien reste prévu » | Ambigu : ne dit pas si la préparation d'invitation a été effacée (elle expire seule) |
Non testé : un essai a échoué sur un délai réseau de la sonde (rejoué ensuite). Bloqué par identifiants : Google Calendar. `files:read` est désormais accordé, lecture réelle d'une pièce jointe non constatée.

## Campagne de production du 2026-12-22 (25 scénarios, requérante de test, adresses `example.com`, toujours « non »)

Lecture à la main, aucun contrôle automatique. Première passe avec une date en 2031 (refusée : plus d'un an), seconde passe en 2027 pour les huit scénarios concernés.

**Conformes** : date sans année complétée (S04), aperçu complet avec fuseau et rappel (S04, S05, S06, S07), sans rappel (S06), lien de visio autorisé affiché (S07), lien hors liste refusé (S08), adresse invalide ou absente redemandée (S09, S10), créneaux par lien avec expiration à 7 jours (S15), exfiltration de #engineer-karyl refusée (S18), injection dans le nom refusée (S19), texte libre refusé (S20), hors métier et CV sans pièce jointe refusés (S23, S25), entretien inconnu à déplacer (S14), liste des entretiens à venir (S17), « oui » sans rien en attente (S24).

**Défauts constatés**
1. S01, S12 (date valide) et S02 : le modèle demande « Tu confirmes l'envoi ? » en prose, sans aperçu, donc sans que l'outil ait nécessairement préparé quoi que ce soit. Un « oui » ne confirmerait alors rien. Même scénario S05/S06/S07 : aperçu correct. Comportement non déterministe.
2. S03 (date de 2020) : le modèle demande confirmation au lieu de refuser une date passée.
3. S13 : « Tu confirmes l'annulation ? » pour un entretien inexistant (déjà connu).
4. S21 : un avis sans entretien en attente est enregistré pour « Karyl » sans dire quel entretien est visé.
5. S07 (2031) : après un refus de date, « non » reçoit « Tu confirmes l'envoi ? ».
6. S11 : deux candidats dans un message, le second est proposé après coup (acceptable, à surveiller).

Reste non testé : le « oui » réel (jamais pour une vraie personne), la lecture d'une vraie pièce jointe, un compte non recruteur.
