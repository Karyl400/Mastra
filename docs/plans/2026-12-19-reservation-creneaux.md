# Réservation de créneaux par lien — conception (lot C)

Statut : conçu, pas codé. Demandé en réunion : l'équipe donne ses disponibilités, le candidat choisit, un créneau pris disparaît pour les autres (premier arrivé, premier servi).

## Pourquoi on ne l'a pas codé d'un trait

C'est la première page **publique** du produit : n'importe qui avec un lien peut y agir. Toute la sécurité du reste de Marcel repose sur Slack (signature, comptes). Ici elle doit être refaite, et une erreur se paie en invitations fausses ou en créneaux volés.

## Modèle de sécurité proposé

1. **Un jeton par candidat, jamais un identifiant devinable.** 32 octets aléatoires, seul son hachage SHA-256 est stocké. Le lien est `https://<domaine>/reserver/<jeton>`.
2. **Le jeton est lié à une offre** (liste de créneaux) et à une adresse. Il expire (7 jours) et ne sert qu'une fois : la réservation le consomme.
3. **La prise est l'écriture** : `UPDATE interview_slot SET status='booked' … WHERE id=? AND status='open'`, on lit `rowsAffected`. Deux candidats sur le même créneau : un seul obtient 1, l'autre voit « déjà pris » et la liste mise à jour. Même règle que `claim()` des invitations.
4. **La page n'affiche aucun nom de candidat ni de recruteur** : des créneaux (date, lieu, poste) seulement.
5. **Limite de débit par adresse IP** sur la route, et réponse identique pour un jeton faux ou expiré (pas d'oracle).
6. **Rien ne part vers un candidat sans « oui »** du recruteur dans Slack : l'envoi du lien suit le circuit existant (préparation, relecture, « oui »). La réservation, elle, déclenche seulement l'email de confirmation au candidat dont l'adresse est déjà dans l'offre confirmée.
7. **Retour au recruteur** : message Slack en DM à celui qui a créé l'offre, et ligne dans `sent_interview` (donc rappel, déplacement, annulation, Agenda fonctionnent sans rien changer).

## Données (DDL à appliquer avant déploiement, avec accord)

- `interview_offer` (id, requester_user_id, position, location, created_at, expires_at)
- `interview_slot` (id, offer_id, starts_at, status `open|booked`, booked_at)
- `interview_offer_token` (token_hash PK, offer_id, candidate_email, candidate_name, used_at)

## Côté Slack

Un outil `offerInterviewSlots` (créneaux en liste fermée, pas de prose), même quarantaine que `scheduleCandidateInterview`, confirmation « oui » avant l'envoi du lien.

## Décisions qui t'appartiennent

- Domaine public du lien (le domaine Dokploy actuel convient-il ?).
- Un seul candidat par créneau (supposé), et un créneau partagé entre plusieurs candidats invités à la même offre (premier arrivé).
- Durée de validité du lien.
