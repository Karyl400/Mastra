# Zone d'incertitude et exemples « presque » : critères fixés avant mesure

Question : un routeur qui peut répondre « je ne sais pas, demande » (au lieu de choisir de force)
et qui a vu des quasi-collisions pendant son réglage se trompe-t-il moins sur les demandes ambiguës ?

## Jeux
- `near-miss.ts` : 48 quasi-collisions (12 par agent), écrites par un sous-agent qui n'a vu ni les exemples
  ni le routeur. Jeu de TEST, jamais utilisé pour régler.
- `holdout.ts` et `must.ts` : contrôle de non-régression seulement. Le holdout a déjà servi une fois et
  l'auteur de ce banc l'a vu : il ne peut pas servir de preuve.

## Routeurs comparés
1. mots-clés seuls ; 2. hybride gelé (exemplars actuels, choix forcé) ; 3. hybride + zone d'incertitude
(exemplars actuels) ; 4. hybride + zone d'incertitude + exemplars « presque » (`exemplars-near.ts`).
Réglages fixés AVANT mesure : score minimal 0,60 (déjà gelé), écart minimal top1-top2 = 0,05, marge collante 0,12.

## Le routeur 4 est retenu seulement si, sur `near-miss.ts` :
1. Précision sur les demandes routées >= 90 %.
2. Taux d'incertain <= 25 %.
3. Au moins la moitié des erreurs du routeur 2 tombent dans la zone d'incertitude (ou sont corrigées).
4. Sur `must.ts` et `holdout.ts` : aucune régression par rapport au routeur 2 (nombre de cas faux non supérieur).

## Rapporté sans seuil
Précision du routeur 2 sur near-miss ; taux d'incertain par agent ; nombre d'appels d'embedding.

## Limites déclarées d'avance
- Un seul sous-agent a écrit le jeu de test ; mêmes familles de modèles que le routeur.
- Les exemples « presque » sont écrits par moi, qui connais les pièges cités dans la recherche : le jeu de test
  peut recouper ces pièges. Je n'ai pas lu near-miss.ts avant de les écrire.
- Aucune donnée de production ; noms fictifs.

## Résultat (mesuré une fois, réglages non modifiés après lecture)
near-miss, 48 cas : mots-clés 15 faux ; hybride forcé 5 faux ; + incertain 90,5 % sur 42 routés, 12,5 % incertain ;
+ incertain + exemplars « presque » 92,7 % sur 41 routés, 14,6 % incertain (7 cas).
Critères : 1 OK (92,7 >= 90) ; 2 OK (14,6 <= 25) ; 3 ÉCHEC (2 erreurs sur 5 évitées, 40 % < 50 %) ; 4 OK (holdout 2 faux
parmi les routés contre 4, must 0 contre 0).
Verdict : NON RETENU selon les critères écrits d'avance. La zone d'incertitude diffère 7 demandes pour n'éviter
qu'une erreur de plus que les exemples « presque » seuls : le coût (7 questions de clarification) dépasse le gain.
Les erreurs restantes (ex. « Retrouve ce qu'a écrit Chidi dans #engineering » -> fiche employé) ont une marge élevée :
aucun seuil de marge ne les attrape. Les exemples « presque » seuls font passer 5 -> 4 faux (near-miss) et 4 -> 3
(holdout) : un cas chacun, dans le bruit. Aucune des deux variantes n'est branchée à Marcel.
