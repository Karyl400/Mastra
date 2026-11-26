# Routage par embeddings : critères fixés avant mesure

Comparaison de trois routeurs sur le même jeu : mots-clés seuls (`routeToAgent` de `src/`),
embeddings seuls, et hybride (échappements par mots-clés, collant conservé, embeddings pour le reste).

Les réglages (marge, score minimal) sont choisis sur le jeu de développement UNIQUEMENT, puis figés.
Le jeu de test final (`holdout.ts`) est écrit avant toute mesure et n'est jamais utilisé pour régler.

## Le routeur hybride est retenu seulement si, sur le jeu de test final :
1. Sa précision dépasse celle des mots-clés seuls d'au moins 5 points. Le jeu fait 60 cas : 5 points valent
   3 cas, un écart faible, et le rapport le dira.
2. Il ne régresse sur aucun des cas « doit router » (`must.ts`) que les mots-clés réussissent.
3. Sa précision sur les messages de suite (`sticky`) n'est pas inférieure à celle des mots-clés.

## Mesures rapportées sans seuil de réussite
- Précision des embeddings seuls (attendue mauvaise sur les messages de suite, sans contexte).
- Latence d'un appel d'embedding : médiane sur 5 appels ; acceptable sous 800 ms.
- Nombre d'appels d'embedding consommés.

## Limites déclarées d'avance
- Les phrases sont écrites par un seul auteur (le même modèle qui a conçu le routeur) : risque de biais.
- Aucun message réel de production n'est utilisé ; noms fictifs uniquement (le texte part chez Google).
- Un résultat favorable ne prouve rien pour la production tant que le routeur n'est pas branché au handler.
