# Annulation d'un entretien déjà envoyé — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** permettre au demandeur de dire « annule l'entretien de jean@exemple.com » : un email d'annulation à gabarit fixe part au candidat, après un « oui » du demandeur.

**Architecture:** une nouvelle table `sent_interview` garde la trace d'un entretien envoyé (rétention : jusqu'à l'entretien + 30 jours, purgée par le cron quotidien). Un nouvel outil `cancelCandidateInterview` prépare l'annulation dans `pending_interview_email` (nouvelle colonne `kind`, défaut `invite`) ; le « oui » est tranché par le code, jamais par le modèle. Reporter = annuler puis redemander une invitation.

**Tech Stack:** TypeScript, Zod 3.25, Drizzle + libsql, Vitest. Règles : ratchet ADR-008, aucun commentaire explicatif dans `src/`, le pourquoi va dans `docs/conception/recruitment.md`.

**Spec:** `docs/superpowers/plans/2026-12-17-agent-recrutement-evolutions.md` (évolution 6).

## Global Constraints

- Le modèle n'écrit AUCUNE prose sortante : l'email d'annulation vient d'un gabarit fixe.
- Rien ne part sans le « oui » du demandeur ; `clear()` rend un compte = la prise.
- L'agent de recrutement n'a aucun outil de lecture : le nom du nouvel outil ne commence pas par `find|get|list|read|search`, et il ne rend jamais l'adresse ni les détails d'un entretien au modèle.
- Rétention de la trace d'un entretien : date de l'entretien + 30 jours.
- DDL en production : uniquement sur accord explicite, AVANT tout déploiement qui l'utilise.

## Fichiers

- Créer `src/features/recruitment/domain/ports/sent-interview.repository.ts` — port.
- Créer `src/features/recruitment/infrastructure/repositories/{in-memory,drizzle}-sent-interview.repository.ts`.
- Modifier `src/infrastructure/database/schema-recruitment.ts` (+ table `sent_interview`, colonne `kind`).
- Créer `scripts/ddl-sent-interview.sql`.
- Créer `src/features/recruitment/domain/services/cancellation-email.ts` — gabarit.
- Créer `src/features/recruitment/application/services/settle-pending-email.ts` — aiguillage invite/annulation + trace.
- Créer `src/features/recruitment/application/tools/cancel-candidate-interview.ts`.
- Modifier le câblage : `agent-tools.ts`, `index.ts`, `agent-capabilities.ts`, `runtime-dependencies.ts`, gestionnaire Slack, cron.

## Tâches

1. Gabarit d'annulation + tests.
2. Port + deux dépôts `sent_interview` + test de contrat partagé + purge (+30 j).
3. Colonne `kind` sur la préparation (port, dépôts, test de contrat).
4. Service d'aiguillage « oui » (invite → enregistre la trace ; annulation → envoie, efface la trace) + tests.
5. Outil `cancelCandidateInterview` + tests (refus : non autorisé, hors Slack, introuvable).
6. Câblage (agent, capacités, gestionnaire, cron) + tests de qualité existants.
7. DDL, page `docs/conception/recruitment.md`, `npm run structure` à zéro aggravé.

Chaque tâche : test rouge → vert → `npm run typecheck && npm run test:unit` → commit local.
