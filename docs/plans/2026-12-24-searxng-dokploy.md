# SearXNG sur Dokploy — mise en place

Écrit pour : la personne qui déploie (Karyl).

## Ce que c'est
SearXNG est un moteur de recherche qui interroge d'autres moteurs à notre place, sans clé d'API. Marcel l'appelle pour l'agent `researchAgent`.

## Fichiers
- `deploy/searxng/settings.yml` : active le format JSON (indispensable, sinon Marcel reçoit une erreur 403), coupe le limiteur (service interne), mode non public.
- `deploy/searxng/docker-compose.yml` : un seul conteneur, port 8080 exposé seulement au réseau interne.

## Étapes (rien n'est fait automatiquement)
1. Dokploy : créer un service « Compose » à partir de `deploy/searxng/docker-compose.yml`, en joignant `settings.yml` à côté.
2. Poser `SEARXNG_SECRET` (chaîne aléatoire de 32 caractères ou plus) dans l'environnement de ce service. Ne pas la mettre dans le dépôt.
3. Ne PAS lui donner de nom de domaine public : seul Marcel doit pouvoir l'appeler.
4. Sur l'application Marcel : poser `SEARXNG_URL=http://<nom-du-service>:8080` puis `WEB_SEARCH=on`, et redéployer.
5. Vérifier : depuis le conteneur Marcel, `GET $SEARXNG_URL/search?q=test&format=json` doit rendre du JSON.

## Limites
- Le quota de 15 recherches par personne et par jour est en mémoire, par instance.
- Les moteurs tiers peuvent bloquer ou ralentir SearXNG : l'adaptateur coupe à 8 secondes et l'agent le dit.
- Sans `WEB_SEARCH=on` et `SEARXNG_URL`, `researchAgent` n'est jamais choisi par le routage.
