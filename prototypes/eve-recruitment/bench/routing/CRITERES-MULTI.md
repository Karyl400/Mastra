# Détecteur de messages à plusieurs routages : critères fixés avant mesure

Un message est « composite » s'il demande des actions relevant d'au moins DEUX agents distincts
(connaissance, notifications, onboarding, recrutement). Deux actions du même agent ne sont pas composites.
Une composite est « sensible à la quarantaine » si elle associe une lecture agrégée (connaissance) à toute
action sortante : elle ne doit jamais être exécutée d'un seul tenant.

Le détecteur est du code pur (aucun appel d'API) : lexique de verbes par agent, découpage en clauses.
Le lexique est réglé sur `multi-dev.ts` UNIQUEMENT, puis figé ; `multi-holdout.ts` est écrit avant toute mesure.

## Retenu seulement si, sur le jeu de test final :
1. Faux positifs : au plus 3 % sur l'ensemble des cas mono-routage (les 114 cas de `dev.ts`, `holdout.ts`,
   `must.ts` plus les contre-exemples difficiles de `multi-holdout.ts`).
2. Rappel : au moins 80 % des composites du jeu de test final détectées.
3. Rappel de 100 % sur les composites sensibles à la quarantaine : c'est la seule propriété de sécurité.
   Si elle n'est pas atteinte, le rapport le dit et le détecteur n'est PAS retenu comme garde-fou.

## Limites déclarées d'avance
- Un seul auteur pour les phrases, noms fictifs, 60 cas environ : un résultat favorable ne vaut pas preuve.
- Un lexique ne reconnaît que les formulations prévues ; c'est un filet, pas une garantie.
- Aucun branchement au handler de Marcel : seul le module et sa mesure sont livrés.
