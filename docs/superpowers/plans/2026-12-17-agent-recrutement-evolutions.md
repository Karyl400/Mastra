# Agent de recrutement : cinq évolutions à classer

Écrit pour : Karyl, qui doit décider de l'ordre et de ce qu'on garde.

Ce document ne contient pas encore de code. Chaque évolution dit ce qu'elle change pour vous, ce qu'il faut décider avant de commencer, ce qui peut mal tourner, et comment on saura qu'elle marche. Quand vous aurez tranché, je transformerai chaque point retenu en plan détaillé, étape par étape.

## Ce qui ne change pas

Trois règles de l'agent actuel restent vraies après chaque évolution, parce qu'elles sont la raison pour laquelle on peut lui faire confiance.

1. Le modèle n'écrit jamais le texte envoyé à une personne extérieure. Le sujet et le corps viennent d'un gabarit.
2. Rien ne part sans le « oui » de la personne qui a fait la demande.
3. L'agent ne peut pas lire vos canaux. Il ne mélange donc jamais une lecture et un envoi vers l'extérieur.

Les points 4 et 5 ci-dessous mettent ces règles à l'épreuve. C'est pour cela qu'ils sont placés en fin de liste.

## Choix retenus après recherche (2026-12-17)

Ces trois choix répondent aux questions ouvertes plus bas. Ils viennent de pages d'éditeurs d'outils et de guides généraux, sans mesure indépendante, et ils doivent être validés par vous.

1. **Document joint.** Un seul document pour tous les candidats au début, tenu à jour par une seule personne nommée (vous ou le manager), relu une fois par trimestre et à chaque changement d'adresse, de lieu ou de règle. Un document par poste seulement si les postes deviennent très différents.
2. **Avis sur les candidats.** Six mois après l'entretien, effacement automatique par la tâche quotidienne qui efface déjà les préparations d'email. Aucune conservation plus longue sans accord écrit du candidat (vivier : douze mois au plus). L'avis ne contient que ce qui sert à décider. Les lois béninoise et nigériane posent le principe d'une durée limitée mais je n'ai trouvé aucun délai chiffré pour les candidats : à vérifier auprès de l'autorité béninoise de protection des données ou d'un juriste avant de figer la règle.
3. **Rappel au candidat.** On construit d'abord l'annulation d'un entretien déjà envoyé, puis le rappel. Le rappel part le matin de la veille (la tâche ne passe qu'une fois par jour), reste court, dit clairement que c'est un rappel, et indique l'adresse du demandeur pour reporter. Il évite le mot « annuler ».

## 1. Des dates plus tolérantes

**Ce que vous verrez.** Vous écrivez « le 15 septembre à 14h ». L'agent ne vous demande plus l'année ni le fuseau horaire dans un format technique. Il prend l'année en cours, ou la suivante si la date est déjà passée, et le fuseau réglé pour l'entreprise. Il vous réaffiche la date en toutes lettres, comme aujourd'hui, et vous confirmez.

**À décider.** Rien d'important. Seulement : si la date donnée est passée de peu (par exemple hier), l'agent la refuse-t-il ou propose-t-il l'année suivante ? Je recommande de refuser et de le dire.

**Risque.** Une mauvaise supposition se voit dans la date réaffichée, avant le « oui ». Le risque est faible, mais c'est la raison pour laquelle on n'enlève jamais ce réaffichage.

**On saura que ça marche quand** les phrases réelles « le 15 septembre à 14h », « jeudi prochain 9h » et « demain 10h30 » aboutissent à la question de confirmation sans aucune question intermédiaire, et que les cas absurdes (date passée, plus d'un an) sont toujours refusés.

**Effort.** Petit. Moins d'une demi-journée.

## 2. Un document fixe en pièce jointe

**Ce que vous verrez.** Vous placez une fois pour toutes un document (par exemple la fiche d'accueil des candidats) à un endroit prévu. Chaque email d'entretien le contient en pièce jointe, et la question de confirmation indique le nom du fichier.

**Variante discutée.** Joindre le fichier que vous déposez dans la conversation. Elle est faisable mais plus risquée et plus lourde : il faut retélécharger le fichier au moment du « oui », vérifier qu'il vous appartient, limiter taille et type, et l'autorisation de lecture de fichiers de l'application Slack n'a jamais été éprouvée par un vrai téléchargement. Je propose donc de commencer par le document fixe, et de faire la variante plus tard si le besoin se confirme.

**À décider.**
- Quel document, et qui le met à jour ?
- Un seul document pour tous les candidats, ou un par poste ?

**Risque.** Le document envoyé ne doit contenir aucune information interne. Il sera lu par des inconnus. C'est à vous de le relire avant de le déposer. Le code vérifie seulement la taille (5 Mo au total) et le type de fichier.

**On saura que ça marche quand** un email d'entretien réel arrive à l'adresse de test avec le bon document, et que sans document configuré l'email part exactement comme avant.

**Effort.** Moyen. Un à deux jours.

## 4. Rappel au candidat avant l'entretien

**Ce que vous verrez.** Au moment de confirmer l'entretien, l'agent vous demande si le candidat doit recevoir un rappel, et quand (la veille, le matin même). Le rappel part tout seul à l'heure prévue, avec un texte fixe qui reprend la date, l'heure et le fuseau.

**Pourquoi c'est plus délicat.** Aujourd'hui, un seul envoi existe et c'est vous qui le validez. Ici, un message partirait plus tard, seul, vers une personne extérieure. Il faut donc que votre « oui » vaille aussi pour ce rappel, et que ce soit écrit clairement dans la question de confirmation. Il faut aussi pouvoir l'annuler.

**À décider.**
- Un rappel ou deux ? La veille seulement, ou aussi le matin même ?
- Que se passe-t-il si l'entretien est annulé ou déplacé ? Aujourd'hui l'agent ne sait pas annuler un entretien déjà envoyé. Sans cette fonction, le rappel pourrait partir pour un entretien qui n'a plus lieu. Je recommande de ne pas faire ce point tant qu'on n'a pas une façon d'annuler.
- La tâche automatique ne passe qu'une fois par jour. Un rappel à une heure précise est donc impossible, seulement « le matin du jour dit ». C'est une limite de l'hébergement actuel.

**Risque.** Envoyer un rappel pour un entretien annulé, ou envoyer deux fois. Les rappels existants sont protégés contre le double envoi, et la même protection servirait ici.

**On saura que ça marche quand** un rappel de test arrive une seule fois, à la bonne date, qu'un entretien annulé n'en déclenche aucun, et que les données du candidat sont effacées après l'envoi.

**Effort.** Important. Trois à cinq jours, plus la décision sur l'annulation.

## 3. Relancer les collègues pour leur avis après l'entretien

**Ce que vous verrez.** Après l'entretien, l'assistant écrit en message privé à la personne qui l'a mené : « Comment s'est passé l'entretien avec Jean ? ». La réponse est enregistrée et vous pouvez la retrouver.

**Pourquoi c'est le plus simple des points qui ajoutent quelque chose.** Les personnes relancées sont des employés déjà présents dans l'annuaire, et le système sait déjà leur envoyer des rappels. Aucune adresse extérieure n'est concernée.

**À décider.**
- Qui doit donner un avis : seulement la personne qui a fait la demande, ou aussi d'autres ? Pour cela, la demande doit pouvoir nommer les participants, ce qu'elle ne fait pas aujourd'hui.
- Où garde-t-on les avis, et combien de temps ? Ce sont des données sur une personne extérieure, jugée par des collègues. Je recommande une durée de conservation courte et définie à l'avance, comme pour les préparations d'email, qui sont effacées automatiquement.
- Format de l'avis : un texte libre, ou une note et une phrase ?

**Risque.** Des jugements sur des candidats conservés trop longtemps ou lisibles par trop de monde. C'est une question de règle de l'entreprise avant d'être une question de code.

**On saura que ça marche quand** la personne reçoit la relance le lendemain de l'entretien, que sa réponse est enregistrée, et que les avis sont effacés à la date prévue.

**Effort.** Moyen à important. Trois à quatre jours, une fois les décisions prises.

## 5. Agenda Google avec lien Meet

**Ce que vous verrez.** L'agent crée l'invitation dans l'agenda, avec un lien Meet. Le candidat reçoit l'invitation en plus de l'email.

**Pourquoi c'est le plus lourd.** C'est la seule évolution qui donne à l'agent un accès à un service extérieur au nom de l'entreprise. Il faut une autorisation côté Google, un nouvel outil pour l'agent, et il faut réexaminer la règle selon laquelle l'agent n'a aucun accès à vos données : un agenda en contient.

**À décider avant toute chose.**
- Quel agenda : celui du manager, un agenda partagé de l'entreprise ?
- Qui d'autre est invité ?
- Si Google refuse ou tombe en panne, l'email part-il quand même, sans lien ?

**Risque.** Une invitation envoyée à une mauvaise adresse, ou un accès trop large à l'agenda. Je recommande de limiter l'autorisation à la seule création d'événements, sans lecture de l'agenda.

**On saura que ça marche quand** une invitation de test créée avec un lien Meet apparaît dans l'agenda de test, que l'agent n'a aucun moyen de lire d'autres événements, et que l'email part correctement si Google est indisponible.

**Effort.** Important. Une à deux semaines, avec la configuration Google côté entreprise.

## Ordre que je recommande

| Ordre | Évolution | Pourquoi à cet endroit |
| ----- | --------- | ---------------------- |
| 1 | Dates tolérantes | Petit, sans risque, gagne un message à chaque demande |
| 2 | Document fixe en pièce jointe | Utile tout de suite, risque faible si le document est relu |
| 3 | Avis des collègues | Valeur réelle, sans écrire à personne d'extérieur |
| 4 | Rappel au candidat | Demande de pouvoir annuler un entretien d'abord |
| 5 | Agenda Google | Le plus utile à terme, mais le plus lourd et le plus sensible |

Par rapport à ma liste précédente, j'ai fait passer la relance des collègues avant le rappel au candidat : relancer les collègues est plus simple que rappeler le candidat, et le rappel n'a de sens que si on peut annuler un entretien.

## Ce que je ne propose pas

- Rédiger l'email avec le modèle, même partiellement. Le gabarit fixe est ce qui rend l'agent sûr.
- Garder une fiche par candidat. Cela ferait de l'agent une base de données de personnes extérieures, avec toutes les obligations qui vont avec.
- Lire la réponse du candidat. Les réponses arrivent dans une boîte mail, pas dans Slack, et rien dans le système ne les lit aujourd'hui.

## Vérifié avant d'écrire

Ces points viennent de la lecture du code et de mes notes de travail du 2026-12-17. Les affirmations sur les autres outils de recrutement viennent de pages commerciales, sans mesure indépendante, et je ne m'en sers que pour la liste des idées. Je n'ai trouvé aucune donnée fiable sur l'effet d'un rappel au candidat sur les absences.
