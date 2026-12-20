# Connexion aux tableaux de bord par email Kisso

Date : 2026-12-20. Statut : plan, rien n'est codé.

## Besoin

Les deux tableaux (`/dashboard` et `/dashboard/recruitment`) ne s'ouvrent aujourd'hui qu'avec un jeton unique
(`DASHBOARD_TOKEN`) que l'administrateur transmet à la main. Demande : se connecter avec son email Kisso.

## Principe retenu : un code à 6 chiffres envoyé par email

1. La personne saisit son email.
2. Si l'adresse est autorisée, le serveur envoie un code à 6 chiffres (SMTP déjà en place).
3. Elle saisit le code. Le serveur rend un jeton de session signé, valable 8 h.
4. La page l'utilise comme elle utilise le jeton aujourd'hui (en-tête `Authorization: Bearer`, `sessionStorage`).

Pourquoi un code plutôt qu'un lien : le lien exige de connaître le domaine public exact (jamais confirmé) et un
scanner de messagerie peut le consommer avant la personne. Le code se tape dans l'onglet déjà ouvert.

## Qui est autorisé

Une adresse passe si les trois conditions sont vraies :
- son domaine est `kissohq.com` (liste dans `DASHBOARD_LOGIN_DOMAINS`, modifiable sans code) ;
- elle correspond à une ligne vivante de `slack_directory` (ni bot, ni compte désactivé, ni invité restreint) ;
- cette ligne porte un rôle `manager` ou `recruiter`.

Le second compte du manager (autre domaine) n'entre pas : la frontière porte sur le compte, comme pour les droits Slack.

## Sécurité

- Réponse identique que l'adresse soit autorisée ou non : on n'apprend rien sur l'annuaire.
- Code à usage unique, 10 minutes, 5 essais, puis il est brûlé. Stocké haché, jamais en clair.
- Au plus 3 envois par heure et par adresse, 10 par heure au total.
- Session signée par HMAC (clé dérivée de `DASHBOARD_TOKEN`), expiration dans la signature, adresse et rôle dedans.
- Le jeton unique actuel reste accepté (secours administrateur). Il peut être retiré plus tard.
- Aucun contenu de message ni donnée candidat n'entre dans l'email : seulement le code.

## Ce qui change

- Nouvelle table `dashboard_login_codes` (adresse, empreinte du code, expiration, essais). DDL dans `scripts/ddl/`,
  à appliquer en production avant le déploiement.
- Deux routes : `POST /dashboard/login/request` et `POST /dashboard/login/verify`.
- Le garde `authorizeDashboard` accepte un jeton de session valide en plus du jeton unique.
- Les deux pages : champ email, puis champ code, puis tableau. Mêmes principes UI/UX que `REGLES.md`.
- Tests : codes expirés, rejoués, mauvais essais, adresse inconnue (même réponse), limites d'envoi, session expirée.
- Pages de conception mises à jour dans le même commit.

## Hors périmètre

Connexion Google ou Slack : écartée, elle demande de nouveaux identifiants à créer côté console.

## Décisions prises (2026-12-20)

1. Entrent seulement les rôles `manager` et `recruiter`.
2. Un recruteur ne voit que la page recrutement ; le manager voit les deux.
3. Option côté tableau de bord uniquement (le produit et ses rôles Slack ne changent pas) : la variable
   `DASHBOARD_ADMIN_EMAILS` liste des adresses qui voient les deux pages, quel que soit leur rôle.
   Vide, personne n'a ce passe-droit. Ce n'est pas un droit produit : l'agent ne la lit jamais.
4. Relevé de l'annuaire (2026-12-20) : Nazer A. et Mistourath IDI ont une adresse `kissohq.com` ; Karyl SOUMAILA
   (recruteuse) a une adresse Gmail. Les adresses de `DASHBOARD_ADMIN_EMAILS` sont donc exemptées de la règle de domaine.
