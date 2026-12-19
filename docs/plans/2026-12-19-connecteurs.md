# Connecteurs et agent d'écoute — conception (lot D)

Statut : conçu, pas codé. Demandé : se connecter à Google Drive, Agenda « et autres », effectuer des actions, se relier à un agent d'écoute des entretiens.

## Ce qui existe

- **Google Agenda** : adaptateur écrit, inactif sans `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `GOOGLE_CALENDAR_REFRESH_TOKEN` (à coller dans Dokploy par toi, jamais dans le chat).
- Le modèle ne rédige rien de sortant et rien ne part sans « oui » : ces règles valent pour tout connecteur.

## Règle commune à tout connecteur (proposée)

Un connecteur est un **port** du domaine (`CalendarPort`, `DrivePort`, …) et un adaptateur d'infrastructure inactif tant que ses identifiants manquent. Chaque action :
1. est une écriture externe à droit déclaré (`defineExternalWrite`),
2. passe par préparation puis « oui » du demandeur,
3. ne reçoit du modèle que des champs fermés (jamais un chemin, une URL ou un identifiant de dossier libre),
4. est journalisée dans `audit_logs` avec le service et l'identifiant de l'objet, pas son contenu.

## Google Drive

Demande : déposer et classer automatiquement les fichiers des candidats.
- **Accord de Nazer requis** (dit en réunion).
- Portée minimale : un seul dossier racine fixé par configuration (`GOOGLE_DRIVE_ROOT_FOLDER_ID`), compte de service ou jeton limité à ce dossier. Aucun accès au reste du Drive.
- Les fichiers ne viennent que de pièces jointes que la personne a déposées dans Slack (déjà contrôlées : PDF, DOCX, Markdown, 5 Mio). Classement par sous-dossier dérivé du poste, en liste blanche de caractères.
- Contrairement à l'agent personnel de la responsable : celui de Marcel écrit, il ne lit pas le Drive (pas de conjonction lecture de contenu + écriture externe, §4.2 de la quarantaine).
- Données personnelles de candidats : prévoir la durée de conservation et l'effacement (le Drive échappe à `forget()`).

## « Et autres » services

Pas de connecteur générique « appelle n'importe quelle API » : ce serait une primitive d'exfiltration. On ajoute un service à la fois, avec son port et sa liste d'actions fermée. À toi de nommer les prochains (Gmail pour lire les candidatures ? tableur ? ATS ?).

## Agent d'écoute des entretiens

Non défini. Questions à trancher avant tout code :
- Que doit-il écouter (réunion Meet transcrite, enregistrement, notes) et où arrive la matière ?
- Que doit-il produire (compte rendu, avis structuré qui alimente `interview_feedback`) ?
- Consentement du candidat et durée de conservation d'une transcription.
Le point d'accroche naturel existe déjà : le recueil d'avis après entretien (`interview_feedback`), que l'agent d'écoute alimenterait au lieu de la saisie du recruteur.
