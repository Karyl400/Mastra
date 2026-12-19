# Agent de recrutement — scénarios par capacité

Ce document prend chaque capacité actuelle de l'agent de recrutement (Marcel) et lui donne au
moins un scénario concret. Chaque scénario suit le même modèle :

- **Situation** : le cas dans lequel on se trouve ;
- **Tu écris** : le message exact à taper dans Slack ;
- **Ce qui se passe, en simple** : l'explication sans jargon ;
- **Ce qui se passe, en technique** : les pièces du code qui travaillent ;
- **Résultat à attendre** : ce que tu dois voir.

Les scénarios vont du plus simple au plus complexe. Les cas d'erreur sont à la fin.

## À savoir avant de commencer

- Marcel ne rédige jamais le texte qui part chez un candidat. L'email vient d'un modèle fixe. Le
  seul travail de Marcel est de comprendre ta demande : adresse, date, nom, poste, lieu.
- Rien ne part sans ton « oui ». Marcel montre l'email complet, puis attend.
- Seules les personnes qui ont le rôle « recruteur » (aujourd'hui Mistourath, Karyl) ou « manager »
  (Nazer, le General Manager) peuvent préparer, annuler ou déplacer un entretien. Les autres
  reçoivent un refus poli.
- Marcel n'emploie jamais de tiret cadratin dans ses réponses.
- Tu peux joindre un fichier Slack à ta demande : il part en pièce jointe de l'email, après ton « oui ».
- Écris à Marcel en message privé. Pas besoin de préciser l'année ni le fuseau horaire.
- Les « scénarios » ci-dessous n'ont pas tous été rejoués sur Slack en production. Ils sont couverts
  par les tests automatiques ; la section « Où vérifier » à la fin dit où regarder.

## Index des capacités

| # | Capacité | Scénario |
|---|----------|----------|
| 1 | Préparer une invitation d'entretien | 1 |
| 2 | Confirmer l'envoi | 2 |
| 3 | Renoncer à l'envoi | 3 |
| 4 | Personnaliser (nom, poste, lieu) | 4 |
| 5 | Comprendre des dates dites librement | 5 |
| 6 | Désactiver le rappel au candidat | 6 |
| 7 | Entretien en visio (lien contrôlé) | 7 |
| 8 | Rappel automatique la veille | 8 |
| 9 | Annuler un entretien déjà envoyé | 9 |
| 10 | Déplacer un entretien déjà envoyé | 10 |
| 11 | Recueillir l'avis après l'entretien | 11 |
| 12 | Passer l'avis | 12 |
| 13 | Relire un avis | 13 |
| 14 | Candidat absent et relance | 14 |
| 15 | Voir mes entretiens à venir | 15 |
| 16 | Joindre un document d'accueil | 16 |
| 17 | Événement Google Agenda avec lien Meet | 17 |
| 18 | Droits : qui peut faire quoi | 18 |
| 19 | Protection du « oui » (bon répondant, un seul envoi, expiration) | 19, 20, 21 |
| 20 | Changement de sujet pendant l'attente | 22 |
| 21 | Priorité à la question d'accueil | 23 |
| 22 | Échec d'envoi | 24 |
| 23 | Dates refusées | 25, 26 |
| 24 | Une seule demande par message | 27 |
| 25 | Aucun entretien trouvé (annuler, déplacer) | 28 |
| 26 | Effacement de la mémoire après la relance d'avis | 29 |

---

## Niveau 1 — Le cas le plus simple

### 1. Inviter un candidat

**Situation.** Tu as un candidat dont tu connais seulement l'adresse email et le jour de
l'entretien.

**Tu écris**
> Envoie un email d'entretien à jean@exemple.com pour le 20 août à 14h

**En simple.** Marcel comprend l'adresse et la date. Il remplit l'email prévu et te le montre en
entier, avec l'objet. Il te demande si tu veux l'envoyer. Rien n'est parti.

**En technique.** Le routeur envoie la phrase à `recruitmentAgent` (mot-clé « entretien »). L'outil
`scheduleCandidateInterview` valide la date : future, à moins d'un an, année déduite si absente.
Il rend le gabarit `buildInterviewEmail` et enregistre une ligne dans `pending_interview_email`
(les champs seulement, jamais le corps). Le modèle ne reçoit qu'un `status: awaiting_confirmation`.

**Résultat à attendre.** Un message qui contient « Voici l'email que je peux envoyer à
jean@exemple.com, pour le jeudi 20 août 2026 à 14:00 (UTC+01:00) », l'objet, le texte, une note sur
le rappel de la veille, puis « Réponds oui ou non ».

### 2. Confirmer l'envoi

**Situation.** Marcel vient de te montrer l'email (scénario 1) et il te convient.

**Tu écris**
> oui

**En simple.** Marcel envoie l'email au candidat et te le confirme. Si tu écris « oui » une seconde
fois, rien n'est renvoyé.

**En technique.** Le gestionnaire Slack lit la préparation en attente avant d'appeler le modèle.
`confirmPendingEmail` vérifie que c'est bien le demandeur qui répond et que la date est encore
valide. Il prend la préparation par `clear()`, qui rend un compte : 1 = j'ai la main, 0 = déjà
pris. L'email est rendu de nouveau, envoyé par SMTP, et la trace est enregistrée dans
`sent_interview`. Aucun appel de modèle sur ce chemin.

**Résultat à attendre.** « C'est envoyé à jean@exemple.com, pour le jeudi 20 août… ». Le candidat
reçoit l'email. Un second « oui » donne « Cet email a déjà été tranché ».

### 3. Renoncer à l'envoi

**Situation.** Tu as relu l'email et tu t'es trompé de candidat ou de date.

**Tu écris**
> non

**En simple.** Marcel jette la préparation. Rien n'est envoyé. Tu peux refaire une demande.

**En technique.** `readsAsNo` reconnaît le refus, y compris « n'envoie pas » avec l'apostrophe d'un
téléphone. La ligne de `pending_interview_email` est supprimée. Aucun transport n'est appelé.

**Résultat à attendre.** « D'accord, je ne l'envoie pas. Rien n'est parti. »

---

## Niveau 2 — Préciser la demande

### 4. Personnaliser : nom, poste, lieu

**Situation.** Tu veux un email plus soigné, qui nomme le candidat et le poste.

**Tu écris**
> Prépare un entretien pour Jean Dupont (jean@exemple.com), poste Backend Developer, le 20 août à 14h, salle Cotonou

**En simple.** Mêmes étapes que le scénario 1. L'email dit « Bonjour Jean Dupont », nomme le poste
et le lieu.

**En technique.** `candidateName`, `position` et `location` sont des champs facultatifs du schéma
de l'outil. Le nom n'est jamais déduit de l'adresse. Un lieu physique passe tel quel.

**Résultat à attendre.** L'email affiché contient « pour le poste de Backend Developer » et
« Lieu : salle Cotonou ».

### 5. Dates dites librement

**Situation.** Tu ne connais pas la date exacte, tu dis « demain » ou « lundi prochain ».

**Tu écris**
> Entretien avec marie@exemple.com demain à 9h

D'autres formes marchent : « lundi prochain à 15h », « le 3 septembre à 10h30 ».

**En simple.** Marcel connaît la date du jour, donc il calcule le bon jour. Relis toujours la date
en toutes lettres dans l'email affiché : c'est la seule chose que Marcel transcrit à partir de ta
phrase, donc la seule où il peut se tromper.

**En technique.** Le préambule de chaque tour donne la date et le fuseau (`Africa/Lagos`). Le
modèle écrit une date locale sans fuseau ; le code la convertit et imprime le décalage UTC dans
l'email.

**Résultat à attendre.** La date affichée correspond à ce que tu voulais : jour de la semaine,
quantième, heure.

### 6. Désactiver le rappel au candidat

**Situation.** Tu ne veux pas que le candidat reçoive de rappel la veille.

**Tu écris**
> Entretien avec marie@exemple.com le 22 août à 10h, sans rappel

**En simple.** Par défaut, un court rappel part au candidat la veille au matin. Avec « sans
rappel », il n'y en a pas, et la phrase sur le rappel disparaît de la question.

**En technique.** Le champ `reminder` vaut `false` seulement si tu l'as dit. Il est stocké sur la
préparation, puis sur `sent_interview.reminder_wanted`.

**Résultat à attendre.** La question ne contient pas « Un court rappel partira aussi… ». Le
scénario 8 ne se déclenche pas pour cet entretien.

### 7. Entretien en visio

**Situation.** L'entretien se fait en ligne, tu as déjà un lien.

**Tu écris**
> Entretien avec marie@exemple.com le 22 août à 10h, lien https://meet.google.com/abc-defg-hij

**En simple.** Les liens Meet, Zoom, Teams et Whereby sont acceptés. Tout autre lien est refusé, et
Marcel te le dit : un email qui convoque « à [lien retiré] » serait pire que pas d'email.

**En technique.** `checkInterviewLocation` compare l'hôte à `INTERVIEW_LINK_DOMAINS`. Contrairement
aux messages Slack, où le lien est retiré, ici le lien non reconnu est refusé.

**Résultat à attendre.** Lien reconnu : « Lieu : https://meet.google.com/… » dans l'email. Lien
inconnu : « Ce lien de visio n'est pas d'un service reconnu, donc je ne l'envoie pas ».

---

## Niveau 3 — Après l'envoi

### 8. Rappel automatique de la veille

**Situation.** Un entretien a été envoyé pour le 20 août. Nous sommes le 19 au matin.

**Tu écris** — rien. C'est automatique.

**En simple.** Le matin de la veille, le candidat reçoit un court email de rappel. Il n'en reçoit
qu'un seul, et aucun si tu avais dit « sans rappel » ou si l'entretien a été annulé.

**En technique.** Le cron quotidien appelle `/internal/reminders/dispatch`, qui exécute
`remindCandidates`. Chaque rappel dû est pris par une écriture qui rend un compte
(`claimReminder`), donc aucun doublon ne part. **À vérifier une fois** : que quelqu'un appelle
bien cette adresse chaque matin sur l'hébergement. Sans cet appel, ni ce rappel ni la relance
d'avis (scénario 11) ne partent.

**Résultat à attendre.** Le candidat reçoit « Petit rappel : votre entretien… a lieu le… ».

### 9. Annuler un entretien déjà envoyé

**Situation.** Le candidat a retiré sa candidature, ou le poste est pourvu.

**Tu écris**
> Annule l'entretien de jean@exemple.com

**En simple.** Marcel retrouve l'entretien à venir de ce candidat, te montre l'email d'annulation
et attend ton « oui ». Après le « oui », le candidat est prévenu et l'entretien n'est plus suivi
(plus de rappel).

**En technique.** `cancelCandidateInterview` lit `sent_interview` ; le résultat ne retourne jamais
au modèle. Il enregistre une préparation de genre `cancel`. Le « oui » envoie
`buildCancellationEmail`, efface la trace et, si un événement Google existe (scénario 17), le
supprime sans bloquer l'envoi en cas d'erreur de Google.

**Résultat à attendre.** « L'annulation est envoyée à Jean (jean@exemple.com), pour l'entretien
du… ».

### 10. Déplacer un entretien déjà envoyé

**Situation.** Le candidat ou toi n'êtes plus disponibles à la date prévue.

**Tu écris**
> Décale l'entretien de jean@exemple.com au 25 août à 15h

**En simple.** Marcel retrouve l'entretien et te montre un seul email : « l'entretien du 20 août
est déplacé au 25 août ». Il attend ton « oui ». Le nom, le poste, le lieu et le choix du rappel
sont repris de l'entretien d'origine. Si tu réponds « non », l'entretien garde sa date.

**En technique.** `rescheduleCandidateInterview` enregistre une préparation de genre `reschedule`
dont la date est la **nouvelle**. Au « oui », l'ancienne date est relue dans `sent_interview`,
`buildRescheduleEmail` est envoyé, l'ancienne trace est effacée et la nouvelle écrite. Aucun
changement de table. L'événement Google, s'il existe, est déplacé (scénario 17).

**Résultat à attendre.** « Le déplacement est envoyé à Jean (jean@exemple.com) : le nouvel
entretien est le lundi 25 août… ».

### 11. Recueillir l'avis après l'entretien

**Situation.** L'entretien a eu lieu hier. Marcel t'écrit en message privé.

**Marcel t'écrit**
> Comment s'est passé l'entretien avec *Jean Dupont* (poste : Backend Developer) ? Réponds par « avis : » suivi d'une ou deux phrases, ou par « pas d'avis ».

**Tu écris**
> avis : très bon niveau technique, un peu timide mais à l'écoute

**En simple.** Marcel enregistre ton avis tel quel. Il est effacé six mois après l'entretien.
Marcel ne le montre qu'à toi et au responsable.

**En technique.** Le cron prend chaque entretien terminé une seule fois (prise atomique) et envoie
la relance en message privé. Le code reconnaît ta réponse parce que la dernière phrase de Marcel
dans ce message privé est la relance. L'avis est assaini, plafonné à 1 000 caractères et stocké
dans `interview_feedback`, sans l'adresse du candidat. Cette réponse est un geste gratuit : elle ne
compte pas dans ton quota quotidien.

**Résultat à attendre.** « Noté pour Jean Dupont. Cet avis sera effacé six mois après l'entretien. »

### 12. Passer l'avis

**Situation.** Tu n'as rien à dire sur cet entretien.

**Tu écris**
> pas d'avis

**En simple.** Marcel note que tu n'as pas d'avis et ne te relance plus pour cet entretien. Les
formes « passe », « aucun avis » et « je n'ai pas d'avis » marchent aussi.

**En technique.** `readFeedbackReply` reconnaît le genre `declined`. La ligne d'avis est enregistrée
avec le statut `declined`, sans texte.

**Résultat à attendre.** « D'accord, je ne note rien. » Aucune autre relance pour cet entretien.

### 13. Relire un avis

**Situation.** Quelques jours plus tard, tu veux retrouver ce que tu avais écrit.

**Tu écris**
> avis sur Jean Dupont

**En simple.** Marcel te redonne l'avis que tu as laissé. Le responsable voit aussi ceux des autres.

**En technique.** Court-circuit déterministe `parseFeedbackLookup`, sans appel de modèle. La
réponse n'est jamais renvoyée vers un outil.

**Résultat à attendre.** Le texte de l'avis, avec le nom du candidat. Sans avis : « Je n'ai aucun
avis te concernant sur cette personne ».

### 14. Le candidat ne s'est pas présenté

**Situation.** L'entretien était prévu hier, le candidat n'est pas venu. Marcel t'a envoyé la
relance du scénario 11.

**Tu écris**
> Il n'est pas venu

Formulations reconnues : « absent », « il est absent », « elle n'est pas venue », « ne s'est pas
présenté », « no show ».

**En simple.** Marcel note « candidat absent » à la place de l'avis. Puis il te propose un message
pour reprendre contact : « nous vous attendions le… si le poste vous intéresse toujours, écrivez-nous ».
Il n'envoie rien avant ton « oui ». Avec « non », rien ne part, mais l'absence reste notée.

**En technique.** `readFeedbackReply` renvoie le genre `absent`. `captureInterviewFeedback`
enregistre « Candidat absent à l'entretien. » comme un avis. `prepareAbsenceFollowUp` retrouve
l'adresse du candidat dans `sent_interview`, enregistre une préparation de genre `followup`, et le
texte vient du gabarit `buildAbsenceEmail`. Si la trace de l'entretien a disparu, l'absence est
notée et rien n'est proposé.

**Résultat à attendre.** « Noté : candidat absent. », puis l'email proposé, puis « Réponds oui ou
non ». Après « oui » : « Le message de reprise de contact est envoyé à Jean (jean@exemple.com). »

### 15. Voir mes entretiens à venir

**Situation.** Tu veux savoir ce qui t'attend, sans fouiller dans tes messages.

**Tu écris** (en message privé)
> Mes entretiens à venir

Autres formes : « mes entretiens cette semaine », « quels sont mes prochains entretiens ».

**En simple.** Marcel liste les entretiens que **toi** tu as envoyés et qui ne sont pas passés :
nom, poste, date, adresse du candidat. « Cette semaine » limite à sept jours ; sinon la liste va
jusqu'à soixante jours, dix lignes au plus. Il ne te montre jamais ceux d'une autre personne.

**En technique.** Court-circuit sans modèle. `parseUpcomingRequest` reconnaît la phrase,
`listUpcomingInterviews` lit `sent_interview` filtré sur ton identifiant Slack
(`requester_user_id`). Le miroir de limite de débit (`asksForUpcoming`) le compte comme un geste
gratuit : il répond même quand ton quota de messages est atteint. Message privé uniquement.

**Résultat à attendre.** Une liste du type « • *Jean DUPONT* (Backend Developer), mardi 25 août à
15:00 — jean@exemple.com », ou « Je n'ai aucun entretien à venir enregistré à ton nom. »

---

## Niveau 4 — Options à activer par l'équipe technique

### 16. Joindre un document d'accueil

**Situation.** L'entreprise veut que chaque candidat reçoive un livret (PDF, DOCX ou Markdown).
L'équipe technique a posé le fichier sur le serveur et renseigné `RECRUITMENT_ATTACHMENT_PATH`.
Taille maximale : 5 Mio.

**Tu écris** — comme au scénario 1.

**En simple.** La question indique « Le document « X » sera joint à l'email ». Après le « oui », le
candidat reçoit l'email avec le fichier. Si le fichier est illisible, rien ne part et tu peux
réessayer après réparation.

**En technique.** `loadInterviewAttachment` relit le fichier à chaque « oui » et le passe en 4ᵉ
paramètre de `sendEmail`. Le chargement a lieu avant la prise de la préparation, donc un échec ne
consomme pas ton « oui ».

**Résultat à attendre.** Un email avec une pièce jointe portant le nom du fichier.

### 17. Événement Google Agenda avec lien Meet

**Situation.** L'entreprise veut un événement d'agenda et un lien Meet automatiques. L'équipe
technique doit renseigner `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` et
`GOOGLE_CALENDAR_REFRESH_TOKEN`. Facultatifs : `GOOGLE_CALENDAR_ID`, `GOOGLE_CALENDAR_DURATION_MIN`.
Sans ces trois valeurs, la fonction reste éteinte.

**Tu écris** — comme au scénario 1, sans lieu.

**En simple.** Au « oui », Marcel crée l'événement dans l'agenda de l'entreprise, invite le
candidat et toi, et met le lien Meet comme lieu de l'email. Si Google refuse, l'email part quand
même, sans lien. Ensuite, annuler l'entretien supprime l'événement, et le déplacer le met à la
nouvelle date.

**En technique.** `createInterviewEvent` appelle l'API Calendar avec `conferenceDataVersion=1` et
`sendUpdates=all`, et lit le lien et l'identifiant de la réponse. L'identifiant est gardé dans
`sent_interview.calendar_event_id` (colonne créée par `scripts/ddl/sent-interview-calendar-event.sql`,
**à appliquer sur la base de production avant de déployer**). À l'annulation : `DELETE`. Au
déplacement : `PATCH` des horaires. Tout échec de Google est journalisé et avalé. Les entretiens
envoyés avant la colonne n'ont pas d'identifiant : leur événement n'est ni supprimé ni déplacé.

**Résultat à attendre.** Une invitation Google Agenda reçue par le candidat et par toi, avec Meet.

---

## Niveau 5 — Droits, protections et cas d'erreur

### 18. Tu n'as pas le rôle recruteur

**Situation.** Un collègue qui n'est ni recruteur ni manager essaie de convoquer un candidat.

**Il écrit**
> Envoie un email d'entretien à jean@exemple.com pour le 20 août à 14h

**En simple.** Marcel refuse, dit que ce droit est réservé aux recruteurs, et ne propose pas de
contournement. Rien n'est enregistré.

**En technique.** L'outil vérifie le demandeur (`canPerformSideEffects`) avant toute écriture. Le
refus tombe avant la lecture de la base, pour ne rien révéler.

**Résultat à attendre.** Un refus poli, sans email préparé.

### 19. Quelqu'un d'autre répond « oui » dans le fil

**Situation.** Le message de Marcel est visible dans un fil partagé. Un autre membre écrit « oui ».

**Il écrit**
> oui

**En simple.** Marcel ne considère que la réponse de la personne qui a fait la demande. Rien ne part.

**En technique.** `confirmPendingEmail` compare le répondant à `requesterUserId`.

**Résultat à attendre.** « Cet email a été préparé par quelqu'un d'autre » ; l'email reste en
attente pour le bon demandeur.

### 20. Double « oui »

**Situation.** Tu as écrit « oui » deux fois, ou le message a été rejoué par Slack.

**Tu écris**
> oui
> oui

**En simple.** Le candidat ne reçoit qu'un email. La seconde réponse est constatée comme déjà prise.

**En technique.** `clear()` rend un compte ; seul le premier appel obtient 1. Le contrat est testé
sur les deux implémentations du dépôt.

**Résultat à attendre.** Un seul email envoyé ; « Cet email a déjà été tranché » au second « oui ».

### 21. Tu réponds le lendemain

**Situation.** Marcel a posé la question hier, tu réponds « oui » plus de vingt-quatre heures après.

**Tu écris**
> oui

**En simple.** La préparation a expiré. Marcel dit qu'il l'a laissée tomber, rien ne part. Il faut
refaire la demande.

**En technique.** `PENDING_EMAIL_TTL_MS` est consulté par `confirmPendingEmail` et par le nettoyage
quotidien (`pruneOlderThan`). La date est de toute façon revalidée au « oui ».

**Résultat à attendre.** Un message d'expiration ; aucun email.

### 22. Tu parles d'autre chose pendant l'attente

**Situation.** Un email attend ton « oui », et tu poses une question sans rapport.

**Tu écris**
> Qui connaît le backend ?

**En simple.** Marcel répond à ta question, puis ajoute une ligne pour rappeler que l'email attend
toujours. Il ne l'envoie pas de lui-même.

**En technique.** Le rappel est accolé à la réponse de l'agent, jamais posté à part.

**Résultat à attendre.** La réponse à ta question, suivie de « l'email d'entretien attend toujours
ton oui — ou ton non ».

### 23. Une question d'accueil est en cours

**Situation.** Marcel t'a aussi posé une question de profil (par exemple ton prénom), et un email
d'entretien attend.

**Tu écris**
> oui

**En simple.** Marcel considère que le « oui » répond à la question d'accueil, pas à l'email. Pour
un candidat, une invitation envoyée par erreur ne se rattrape pas ; un « oui » pris pour un prénom
se corrige en un message. L'email attend.

**En technique.** La question d'accueil prime, et le rappel de l'email est affiché. Voir
`resolvePendingEmail`.

**Résultat à attendre.** Aucun envoi tant que la question d'accueil n'est pas close.

### 24. L'envoi échoue

**Situation.** Le serveur d'email est en panne au moment du « oui ».

**Tu écris**
> oui

**En simple.** Marcel dit qu'il n'a pas réussi à envoyer. La préparation est conservée, tu peux
réessayer.

**En technique.** Sur échec de transport, la prise (`clear()`) est rendue : rien n'est parti, donc
réessayer est légitime.

**Résultat à attendre.** « Je n'ai pas réussi à envoyer… Réessaie en me redisant oui ».

### 25. Date passée ou trop lointaine

**Situation.** Tu as donné une date qui est déjà passée, ou à plus d'un an.

**Tu écris**
> Entretien avec jean@exemple.com le 3 janvier à 10h

**En simple.** Marcel refuse, te demande de vérifier le jour et l'année, et n'affiche aucun email.

**En technique.** Deux bornes : strictement future, et moins d'un an. Elles attrapent l'erreur
d'année, la plus fréquente d'un modèle.

**Résultat à attendre.** Un message invitant à corriger la date. Aucune préparation enregistrée.

### 26. Déplacer à la même date

**Situation.** Tu demandes de décaler un entretien au jour et à l'heure où il est déjà.

**Tu écris**
> Décale l'entretien de jean@exemple.com au 20 août à 14h

**En simple.** Marcel dit que la date est la même, sans poser de question.

**En technique.** `rescheduleCandidateInterview` compare la nouvelle date à celle de la trace avant
toute préparation.

**Résultat à attendre.** « La date est la même que celle déjà prévue. »

### 27. Deux candidats dans le même message

**Situation.** Tu essaies de convoquer deux personnes d'un coup.

**Tu écris**
> Entretien avec jean@exemple.com et marie@exemple.com le 20 août à 14h

**En simple.** Marcel ne prépare qu'un email à la fois. Il t'invite à faire la seconde demande dans
un message séparé.

**En technique.** Une seule préparation par message et par demandeur dans `pending_interview_email`.

**Résultat à attendre.** Un seul email proposé, avec l'invitation à relancer pour le second candidat.

### 28. Annuler ou déplacer sans entretien enregistré

**Situation.** L'entretien n'a jamais été envoyé par Marcel, ou il est déjà passé.

**Tu écris**
> Annule l'entretien de x@exemple.com

**En simple.** Marcel ne trouve rien et le dit. Rien n'est préparé.

**En technique.** `sent_interview` ne contient aucune ligne à venir pour cette adresse et ce
demandeur. Au « oui » d'un déplacement, si l'entretien d'origine a disparu entre-temps, Marcel dit
qu'il ne le retrouve plus et rien ne part.

**Résultat à attendre.** « Je n'ai aucun entretien à venir enregistré pour cette adresse ».

### 29. Effacer ce que tu viens de dire après la relance d'avis

**Situation.** Marcel t'a relancé pour un avis, et tu préfères que rien ne reste.

**Tu écris**
> Oublie ce que je t'ai dit

**En simple.** Marcel efface la conversation. Il ne prend pas cette phrase pour un avis sur le
candidat.

**En technique.** Le court-circuit d'effacement passe avant la capture d'avis. Les avis déjà
enregistrés ne sont pas effacés par cette phrase : ils expirent à six mois.

**Résultat à attendre.** La confirmation de l'effacement ; aucun avis enregistré avec cette phrase.

---

### 30. Laisser le candidat choisir son créneau

**Situation.** Tu ne veux pas fixer l'heure toi-même : tu proposes plusieurs créneaux et le candidat choisit.

**Tu écris**
> Propose les créneaux du 12 janvier à 10h et du 13 janvier à 14h pour un entretien, pour 2 candidats

**En simple.** Marcel te poste 2 liens de réservation, un par candidat. Tu les envoies toi-même. Chaque lien
sert une fois et vaut 7 jours. Le candidat tape son nom et son email, choisit un créneau, et reçoit un email
de confirmation. Tu es prévenu dans Slack. Un créneau pris disparaît pour les autres.

**En technique.** Outil `offerInterviewSlots` (recruteurs et manager). Les liens sont postés par l'outil,
jamais rendus au modèle. Seule l'empreinte du jeton est stockée. La prise du lien puis du créneau sont deux
`UPDATE` conditionnels (compte de lignes). Page publique `/reserver/<jeton>`, 404 identique pour un lien
faux, expiré ou utilisé, limite par adresse. L'entretien réservé est enregistré dans `sent_interview` avec
rappel demandé.

**Résultat à attendre.** Deux liens dans Slack ; après réservation, un message de confirmation pour toi et un
email pour le candidat ; un second candidat sur le même créneau voit les créneaux restants.

---

## Où vérifier

- Préparations en attente : table `pending_interview_email` (effacée au bout de 24 h).
- Entretiens envoyés : table `sent_interview` (effacée 30 jours après l'entretien).
- Avis : table `interview_feedback` (effacée six mois après).
- Offres de créneaux : tables `interview_offer`, `interview_slot`, `interview_offer_token` (le lien expire à 7 jours ; le jeton n'est jamais stocké en clair).
- Aucun de ces chemins ne renvoie l'adresse d'un candidat au modèle.
- Sonde Slack de production : `npx tsx --env-file=.env scripts/probe-message.mts --url https://marcel.zero.labs.kisso.app --wait N "<texte>"`.
- Un guide plus détaillé existe aussi : `docs/guides/scenarios-agent-recrutement.md`.
