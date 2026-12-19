# Agent de recrutement — scénarios d'utilisation

Chaque scénario donne : ce qu'on écrit à Marcel dans Slack, ce qui se passe derrière (d'abord en
mots simples, puis en termes techniques) et le résultat à obtenir. Ils vont du plus simple au
plus complexe. Le dernier groupe couvre les cas d'erreur.

**À savoir avant de commencer**

- Marcel ne rédige jamais le texte qui part chez un candidat. L'email vient d'un modèle fixe : le
  seul travail de Marcel est de comprendre la demande (adresse, date, nom…).
- Rien ne part sans ton « oui ». Marcel affiche l'email complet, puis attend.
- Seul le responsable désigné (Nazer, le General Manager) peut préparer, annuler ou déplacer un
  entretien. Les autres reçoivent un refus poli.
- Écris dans un message privé à Marcel. Pas besoin de donner l'année ni le fuseau horaire.

---

## Niveau 1 — Le cas le plus simple

### 1. Inviter un candidat (adresse et date seulement)

**Tu écris**
> Envoie un email d'entretien à jean@exemple.com pour le 20 août à 14h

**Ce qui se passe, en simple.** Marcel comprend l'adresse et la date, remplit l'email prévu et te
le montre en entier avec l'objet. Il te demande si tu veux l'envoyer. Rien n'est parti.

**Derrière, en technique.** Le routeur envoie la phrase à `recruitmentAgent` (mot-clé
« entretien »). L'outil `scheduleCandidateInterview` valide la date (future, à moins d'un an,
l'année est déduite si absente), rend le gabarit `buildInterviewEmail`, enregistre une ligne dans
`pending_interview_email` (champs seulement, jamais le corps) et poste la question. Le modèle ne
reçoit qu'un `status: awaiting_confirmation`.

**Résultat à obtenir.** Un message de Marcel qui contient : « Voici l'email que je peux envoyer à
jean@exemple.com, pour le jeudi 20 août 2026 à 14:00 (UTC+01:00) », l'objet, le texte, une note
sur le rappel de la veille, puis « Réponds oui ou non ».

### 2. Confirmer l'envoi

**Tu écris**
> oui

**Ce qui se passe, en simple.** Marcel envoie l'email au candidat et te le confirme. Si tu écris
« oui » une seconde fois, il ne renvoie rien.

**Derrière, en technique.** Le gestionnaire Slack lit la préparation en attente avant le modèle.
`confirmPendingEmail` vérifie que c'est bien le demandeur qui répond et que la date est encore
valide, puis prend la préparation par `clear()` (qui rend un compte : 1 = j'ai la main, 0 = déjà
pris). L'email est rendu de nouveau, envoyé par SMTP, et la trace de l'entretien est enregistrée
dans `sent_interview`. Aucun appel de modèle sur ce chemin.

**Résultat à obtenir.** « C'est envoyé à jean@exemple.com, pour le jeudi 20 août… ». Le candidat
reçoit l'email. Un second « oui » donne : « Cet email a déjà été tranché ».

### 3. Renoncer

**Tu écris**
> non

**Ce qui se passe, en simple.** Marcel jette la préparation. Rien n'est envoyé.

**Derrière, en technique.** `readsAsNo` reconnaît le refus (y compris « n'envoie pas » avec une
apostrophe de téléphone). La ligne est supprimée, aucun transport n'est appelé.

**Résultat à obtenir.** « D'accord, je ne l'envoie pas. Rien n'est parti. » Aucun email.

---

## Niveau 2 — Préciser la demande

### 4. Donner le nom, le poste et le lieu

**Tu écris**
> Prépare un entretien pour Jean Dupont (jean@exemple.com), poste Backend Developer, le 20 août à 14h, salle Cotonou

**En simple.** Les mêmes étapes que le scénario 1, avec un email plus personnalisé : « Bonjour
Jean Dupont », le poste et le lieu apparaissent.

**En technique.** `candidateName`, `position`, `location` sont des champs facultatifs du schéma.
Le nom n'est jamais déduit de l'adresse. Le lieu physique passe tel quel.

**Résultat à obtenir.** L'email affiché contient « pour le poste de Backend Developer » et
« Lieu : salle Cotonou ».

### 5. Dates dites autrement

**Tu écris**
> Entretien avec marie@exemple.com demain à 9h
> (ou : lundi prochain à 15h / le 3 septembre à 10h30)

**En simple.** Marcel connaît la date du jour, donc « demain » et « lundi prochain » fonctionnent.
Relis toujours la date en toutes lettres dans l'email affiché : c'est la seule chose que Marcel
transcrit à partir de ta phrase.

**En technique.** Le préambule de chaque tour donne la date et le fuseau (`Africa/Lagos`). Le
modèle écrit une date locale sans fuseau ; le code la convertit et imprime le décalage UTC dans
l'email.

**Résultat à obtenir.** La date affichée correspond à ce que tu voulais : jour de la semaine,
quantième, heure.

### 6. Refuser le rappel

**Tu écris**
> Entretien avec marie@exemple.com le 22 août à 10h, sans rappel

**En simple.** Par défaut, un court rappel part au candidat la veille au matin. Avec « sans
rappel », il n'y en a pas, et la note du rappel disparaît de la question.

**En technique.** Le champ `reminder` vaut `false` seulement si tu l'as dit. Il est stocké sur
la préparation puis sur `sent_interview.reminder_wanted`. Le cron `/internal/reminders/dispatch`
envoie les rappels dus.

**Résultat à obtenir.** La question ne contient pas « Un court rappel partira aussi… ».

### 7. Donner un lien de visio

**Tu écris**
> Entretien avec marie@exemple.com le 22 août à 10h, lien https://meet.google.com/abc-defg-hij

**En simple.** Les liens Meet, Zoom, Teams et Whereby sont acceptés. Un autre lien est refusé, et
Marcel te le dit.

**En technique.** `checkInterviewLocation` compare l'hôte à `INTERVIEW_LINK_DOMAINS`. Contrairement
à Slack, un lien non reconnu est refusé et non retiré : un email qui convoque « à [lien retiré] »
serait pire que pas d'email.

**Résultat à obtenir.** Lien reconnu : « Lieu : https://meet.google.com/… » dans l'email. Lien
inconnu : « Ce lien de visio n'est pas d'un service reconnu, donc je ne l'envoie pas ».

---

## Niveau 3 — Après l'envoi

### 8. Annuler un entretien déjà envoyé

**Tu écris**
> Annule l'entretien de jean@exemple.com

**En simple.** Marcel retrouve l'entretien à venir de ce candidat, te montre l'email d'annulation
et attend ton « oui ». Après le « oui », le candidat est prévenu et l'entretien n'est plus suivi
(plus de rappel).

**En technique.** `cancelCandidateInterview` lit `sent_interview` (le modèle ne reçoit jamais le
résultat), enregistre une préparation de type `cancel`. Le « oui » envoie `buildCancellationEmail`
puis efface la trace.

**Résultat à obtenir.** « L'annulation est envoyée à Jean (jean@exemple.com), pour l'entretien du… ».
Sans entretien enregistré : « Je n'ai aucun entretien à venir enregistré pour cette adresse ».

### 9. Déplacer un entretien déjà envoyé

**Tu écris**
> Décale l'entretien de jean@exemple.com au 25 août à 15h

**En simple.** Marcel retrouve l'entretien, te montre un seul email qui dit « l'entretien du 20 août
est déplacé au 25 août », puis attend ton « oui ». Le nom, le poste, le lieu et le choix du rappel
sont repris de l'entretien d'origine. Si tu réponds « non », l'entretien garde sa date.

**En technique.** `rescheduleCandidateInterview` enregistre une préparation de type `reschedule`
dont la date est la NOUVELLE. Au « oui », l'ancienne date est relue dans `sent_interview`,
`buildRescheduleEmail` est envoyé, l'ancienne trace est effacée et la nouvelle écrite. Aucun
changement de table. Si un événement Google Agenda existe (scénario 14), il est déplacé aussi, sans
bloquer l'envoi en cas d'erreur de Google.

**Résultat à obtenir.** « Le déplacement est envoyé à Jean (jean@exemple.com) : le nouvel entretien
est le lundi 25 août… ». Cas de refus : date passée, même date que l'actuelle, aucun entretien
trouvé.

### 10. Le rappel automatique de la veille

**Tu écris** — rien. C'est automatique.

**En simple.** Le matin de la veille de l'entretien, le candidat reçoit un court email de rappel.
Il n'est envoyé qu'une fois, et pas du tout si tu avais dit « sans rappel » ou si l'entretien a été
annulé.

**En technique.** Le cron quotidien appelle `remindCandidates`, qui prend chaque rappel dû par une
écriture qui rend un compte (`claimReminder`) pour qu'aucun doublon ne parte. À vérifier une fois :
que quelqu'un appelle bien `/internal/reminders/dispatch` chaque matin sur l'hébergement.

**Résultat à obtenir.** Le candidat reçoit « Petit rappel : votre entretien… a lieu le… ».

### 11. L'avis après l'entretien

**Tu écris** — tu reçois, le lendemain, un message privé de Marcel :
> Comment s'est passé l'entretien avec *Jean Dupont* (poste : Backend Developer) ? Réponds par « avis : » suivi d'une ou deux phrases, ou par « pas d'avis ».

Tu réponds, par exemple :
> avis : très bon niveau technique, un peu timide mais à l'écoute

**En simple.** Marcel enregistre ton avis tel quel. Tu peux répondre « pas d'avis » pour passer.
L'avis est effacé six mois après l'entretien. Marcel ne le renvoie jamais à personne d'autre que
toi et au responsable.

**En technique.** Le cron prend chaque entretien terminé une seule fois (prise atomique) et envoie
la relance par message privé. La réponse est reconnue par le code : la dernière phrase de Marcel
dans ce message privé est la relance. L'avis est assaini, plafonné à 1 000 caractères et stocké
dans `interview_feedback` sans l'adresse du candidat. Un « oublie ce que je t'ai dit » après la
relance efface, il n'est pas pris pour un avis.

**Résultat à obtenir.** « Noté pour Jean Dupont. Cet avis sera effacé six mois après l'entretien. »

### 12. Relire un avis

**Tu écris**
> avis sur Jean Dupont

**En simple.** Marcel te redonne l'avis que tu as laissé. Le responsable voit aussi ceux des
autres. Sans avis te concernant : « Je n'ai aucun avis te concernant sur cette personne ».

**En technique.** Court-circuit déterministe `parseFeedbackLookup`, sans appel de modèle. La
réponse n'est jamais renvoyée vers un outil.

**Résultat à obtenir.** Le texte de l'avis, avec le nom du candidat.

---

### 12 bis. Le candidat ne s'est pas présenté

**Tu écris** (en réponse à la relance « Comment s'est passé l'entretien avec… ? »)
> Il n'est pas venu

Formulations reconnues : « absent », « il est absent », « elle n'est pas venue », « ne s'est pas
présenté », « no show ».

**En simple.** Marcel note « candidat absent » à la place de l'avis, puis te montre un message
pour reprendre contact avec le candidat : « nous vous attendions le… si le poste vous intéresse
toujours, écrivez-nous ». Il n'envoie rien avant ton « oui ». Avec « non », rien ne part, mais
l'absence reste notée.

**En technique.** `readFeedbackReply` renvoie le genre `absent`. `captureInterviewFeedback`
enregistre l'avis « Candidat absent à l'entretien. » (relisible par « avis sur <nom> », effacé
après six mois). `prepareAbsenceFollowUp` retrouve l'adresse du candidat dans `sent_interview` en
recalculant l'identifiant d'avis, puis enregistre une préparation de genre `followup`. Le texte
vient d'un gabarit fixe (`buildAbsenceEmail`). Aucun changement de table. Si la trace de
l'entretien a disparu, l'absence est notée et rien n'est proposé.

**Résultat à obtenir.** « Noté : candidat absent. », puis l'email proposé avec « Cet envoi est
définitif. Réponds oui ou non ». Après « oui » : « Le message de reprise de contact est envoyé à
Jean (jean@exemple.com). »

### 12 ter. Voir mes entretiens à venir

**Tu écris** (en message privé à Marcel)
> Mes entretiens à venir

ou « mes entretiens cette semaine », « quels sont mes prochains entretiens ».

**En simple.** Marcel te liste les entretiens que **toi** tu as envoyés et qui ne sont pas encore
passés : nom, poste, date et adresse du candidat. « Cette semaine » limite à sept jours, sinon la
liste va jusqu'à soixante jours, dix lignes au plus. Il ne te montre jamais ceux d'une autre
personne.

**En technique.** Court-circuit sans modèle : `parseUpcomingRequest` reconnaît la phrase,
`listUpcomingInterviews` lit `sent_interview` filtré sur ton identifiant Slack (colonne
`requester_user_id`). Il compte comme un geste gratuit dans le miroir de limite de débit
(`asksForUpcoming`), donc il répond même quand ton quota de messages est atteint. Message privé
uniquement.

**Résultat à obtenir.** Une liste du type « • *Jean DUPONT* (Backend Developer), mardi 25 août à
15:00 — jean@exemple.com », ou « Je n'ai aucun entretien à venir enregistré à ton nom. »

## Niveau 4 — Options à activer par l'équipe technique

### 13. Document d'accueil joint

**Mise en place.** Poser le fichier sur le serveur et renseigner `RECRUITMENT_ATTACHMENT_PATH`
(PDF, DOCX ou Markdown, 5 Mio au plus au total).

**Tu écris.** Comme au scénario 1.

**En simple.** La question de confirmation indique « Le document « X » sera joint à l'email ».
Après le « oui », le candidat reçoit l'email avec le fichier. Si le fichier est illisible, rien
ne part et tu peux réessayer après réparation.

**En technique.** `loadInterviewAttachment` relit le fichier à chaque « oui » et le passe en 4ᵉ
paramètre de `sendEmail`. Le chargement a lieu avant la prise de la préparation.

**Résultat à obtenir.** Un email avec une pièce jointe portant le nom du fichier.

### 14. Événement Google Agenda avec lien Meet

**Mise en place.** Renseigner `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` et
`GOOGLE_CALENDAR_REFRESH_TOKEN` (facultatifs : `GOOGLE_CALENDAR_ID`, `GOOGLE_CALENDAR_DURATION_MIN`).

**Tu écris.** Comme au scénario 1, sans lieu.

**En simple.** Au « oui », Marcel crée l'événement dans l'agenda de l'entreprise, invite le
candidat et toi, et met le lien Meet comme lieu de l'email. Si Google refuse ou tombe, l'email
part quand même, sans lien. Ensuite, annuler l'entretien supprime l'événement, et le déplacer
met l'événement à la nouvelle date, avec une nouvelle notification au candidat par Google. Si
Google refuse à ce moment-là, l'email part quand même et l'erreur est journalisée.

**En technique.** `createInterviewEvent` appelle l'API Calendar avec `conferenceDataVersion=1` et
`sendUpdates=all`, et lit le lien et l'identifiant de l'événement dans la réponse. L'identifiant est
gardé dans `sent_interview.calendar_event_id` (colonne à ajouter, fichier
`scripts/ddl/sent-interview-calendar-event.sql`). À l'annulation, `DELETE` de l'événement ; au
déplacement, `PATCH` de ses horaires, l'identifiant suivant la nouvelle trace. Tout échec est
journalisé et avalé. Les entretiens envoyés avant la colonne n'ont pas d'identifiant : leur
événement n'est ni supprimé ni déplacé.

**Résultat à obtenir.** Une invitation Google Agenda reçue par le candidat et par toi, avec Meet.

---

## Niveau 5 — Cas limites et erreurs

| # | Situation | Tu écris | Ce qui se passe | Résultat attendu |
|---|-----------|----------|-----------------|------------------|
| 15 | Tu n'es pas le responsable désigné | « Envoie un email d'entretien à… » | L'outil refuse avant toute écriture | Marcel dit que seul Nazer peut le faire, sans proposer de contournement |
| 16 | Quelqu'un d'autre répond « oui » dans le fil | « oui » | Le répondant n'est pas le demandeur | « Cet email a été préparé par quelqu'un d'autre » ; rien ne part |
| 17 | La date est passée ou à plus d'un an | « …le 3 janvier à 10h » | La date est refusée | Marcel demande de vérifier le jour et l'année ; rien n'est affiché |
| 18 | Tu ne réponds pas pendant plus d'un jour | « oui » le lendemain | La préparation a expiré | Marcel dit qu'il a laissé tomber l'email, rien n'est parti |
| 19 | Tu parles d'autre chose pendant l'attente | « Qui connaît le backend ? » | Marcel répond, puis rappelle que l'email attend | Une ligne en fin de réponse : « l'email d'entretien attend toujours ton oui — ou ton non » |
| 20 | Une question d'accueil est en cours | « oui » | La réponse est réservée à la question d'accueil | Le « oui » n'envoie rien tant que la question n'est pas close |
| 21 | L'envoi échoue (SMTP) | « oui » | La prise est rendue, la préparation reste | « Je n'ai pas réussi à envoyer… Réessaie en me redisant oui » |
| 22 | Deux candidats dans le même message | « …jean@… et marie@… » | Une seule préparation par message | Marcel invite à faire la seconde demande dans un message séparé |
| 23 | Annuler ou déplacer sans entretien enregistré | « Annule l'entretien de x@… » | Aucune trace à venir | « Je n'ai aucun entretien à venir enregistré pour cette adresse » |
| 24 | Entretien déplacé à la même date | « Décale… au même jour » | Refus avant toute question | Marcel dit que la date est la même |
| 25 | Le candidat est introuvable après le « oui » de déplacement | « oui » | L'entretien d'origine a été annulé ou purgé entre-temps | « Je ne retrouve plus l'entretien d'origine… rien n'est parti » |

---

## Où vérifier

- Les préparations en attente : table `pending_interview_email` (effacée au bout de 24 h).
- Les entretiens envoyés : table `sent_interview` (effacée 30 jours après l'entretien).
- Les avis : table `interview_feedback` (effacée six mois après).
- Aucun de ces chemins ne renvoie l'adresse d'un candidat au modèle.
