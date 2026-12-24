# Plan : produit proactif, cache sémantique, recherche Internet, RAG avancé

Écrit le 2026-12-24. Statut : **plan à valider, rien n'est implémenté.** Il englobe et complète `docs/plans/2026-12-23-rag-documents.md` (le lot 4 en reprend les décisions : embedding local dédié, plusieurs documents, limites ADR-012).

## 0. Ce que disent les recherches (sources en fin de page)

Les sources sont en grande partie des blogs d'éditeurs : les chiffres de gain sont des allégations, pas des mesures indépendantes. Ce qui revient partout, sans chiffre :

- **Proactif = déclencheurs, pas devinettes.** Les « agents ambiants » (Moveworks, Writer, Slack) surveillent des signaux (calendrier, tickets, messages, échéances) et agissent ou préviennent. Le cœur de décision reste déterministe et indépendant de la source du déclencheur ; le modèle ne sert qu'à rédiger ou classer. Journal de chaque déclenchement exigé : des déclencheurs non coordonnés font perdre la visibilité.
- **Onboarding chez les grands** (Salesforce, ServiceNow, Workday, Moveworks) : checklist suivie dans Slack, relances au bon moment, rappels de formation et d'acceptation de règles, coaching sur toute la durée de présence, démarrage par des flux répétitifs liés à un événement.
- **Cache sémantique.** Seuil de départ prudent (0,85 à 0,95 selon les sources, dépend du modèle d'embedding), exiger une marge au-dessus du seuil, cache exact devant, **une étape de vérification** entre le résultat vectoriel et la réponse servie. Un seuil seul n'est pas une garantie de sécurité.
- **Recherche web pour agents.** Liste blanche de domaines **dans le code**, jamais dans le prompt ; résultats traités comme données non fiables ; aucune API ne supprime l'injection de prompt, la défense côté agent reste nécessaire.
- **RAG avancé.** Base : recherche hybride (vecteurs + BM25) fusionnée par RRF (k = 60), puis un reranker croisé sur une cinquantaine de candidats pour garder 4 à 5 passages ; découpage selon la structure du document ; « contextual retrieval » (préfixer chaque passage de son contexte de document avant indexation).

## 1. Principes communs (valables pour les quatre lots)

- **Zéro token par défaut** : le déclenchement, la décision, les gabarits sont du code. Le modèle n'est appelé que quand il faut vraiment comprendre ou rédiger.
- **Aucun texte sortant vers l'extérieur rédigé par le modèle** (règle de `recruitment`) : les messages automatiques viennent de gabarits.
- **Chaque action automatique est journalisée** (`audit_logs`), a un mode essai (dry-run) et un interrupteur.
- **Chaque nouvelle table** : DDL dans `scripts/ddl/`, appliquée en production AVANT le déploiement, et seulement après ton « oui » explicite.
- **Chaque dossier touché** reçoit à jour ses pages `code.md` et `explication.md`. Chaque erreur ou découverte va dans `REGLES.md`.
- **Limites de structure** (ADR-012) respectées : 150 lignes, 5 fonctions, 30 lignes par fonction, 15 fichiers par dossier. TDD.

## 2. Lot 1 : proactivité

### Constat dans le dépôt
Une horloge existe déjà : la route `/internal/reminders/dispatch` (cron quotidien, protégée par `CRON_SECRET`) appelle les rappels, les relances d'avis, les rappels de candidats et l'effacement. Il manque un **moteur de règles unique** : chaque relance actuelle est un cas particulier.

### Construction
- Un **moteur de relances** (`src/features/proactive/`) : une règle = un déclencheur (un état en base + un délai), une condition de silence (ne rien faire si déjà fait), un gabarit, un destinataire, un plafond. Le moteur est appelé par le cron existant, sans nouvelle infrastructure.
- **Garde-fous de politesse** : au plus **2 messages automatiques par personne et par jour**, heures calmes (par défaut 8 h à 18 h, fuseau `Africa/Lagos`), arrêt par la phrase « arrête les relances » (mémorisé par personne), table `proactive_log` (qui, quelle règle, quand) qui sert aussi d'anti-doublon.
- Règles proposées, par agent :

| Agent | Règle | Destinataire |
| --- | --- | --- |
| Onboarding | Profil non complété 2 jours après l'arrivée, puis 5 jours | le nouvel arrivant |
| Onboarding | Profil toujours incomplet à 7 jours | le manager (une fois) |
| Onboarding | Bilan de bienvenue à J+1, J+7, J+30 (« comment ça se passe ? »), réponse archivée | le nouvel arrivant |
| Onboarding | Récapitulatif hebdomadaire des arrivées et blocages | le manager |
| Recrutement | Programme du jour (entretiens, créneaux, avis attendus) chaque matin | les recruteurs |
| Recrutement | Lien de créneaux non utilisé à J+3 : relance suggérée (le recruteur confirme, le candidat n'est jamais relancé seul) | le recruteur |
| Recrutement | Offres de créneaux qui expirent dans 24 h | le recruteur |
| Connaissance | Engagements et échéances repérés dans les canaux (`knowledge_facts`, types engagement et échéance) à J-1 | l'auteur |
| Connaissance | Résumé hebdomadaire de canaux choisis (le code de livraison de résumés existe déjà) | les abonnés |
| Notification | Rappels programmés (existe) | la personne |

- **Nouvel agent : aucun nécessaire pour ce lot.** Les règles sont du code ; ajouter un agent coûterait des jetons pour rien. Un agent « coach » conversationnel pourrait venir plus tard, sur les réponses aux bilans.

## 3. Lot 2 : cache sémantique

### Risque central
Une réponse mise en cache pour une personne peut être fausse ou **indiscrète** pour une autre (droits différents, données personnelles, « aujourd'hui »). Le cache ne doit donc servir que des réponses **publiques et intemporelles**.

### Construction
- Couche devant les agents, dans le traitement d'un message, après les court-circuits gratuits et avant `agent.generate()`.
- **Admission à l'écriture** (liste fermée) : réponse produite **sans aucun appel d'outil**, par un agent de lecture seule, sans identité du demandeur dans la question ni dans la réponse, sans mot du temps (« aujourd'hui », « demain », dates), sans prénom ni adresse, texte assaini. Aucune réponse d'un outil agissant n'est jamais mise en cache.
- **Clé** : agent + niveau d'accès + langue. Un niveau `readonly` ne reçoit jamais la réponse construite pour `full`.
- **Deux étages** : correspondance exacte du texte normalisé (aucun risque), puis vecteur : seuil **0,92** et marge de 0,02 au-dessus du second meilleur, avec le modèle e5 local du lot 4 (aucune donnée ne sort).
- **Vérification** avant de servir un hit vectoriel : mêmes nombres, mêmes noms propres et mêmes négations dans la question et dans la question en cache, sinon on laisse passer au modèle.
- **TTL 24 h**, purgé par le cron ; vidé à chaque déploiement qui change les consignes d'un agent (empreinte des instructions dans la clé).
- **Mode ombre d'abord, 7 jours** : le cache calcule ce qu'il aurait servi et le journalise sans rien servir ; on mesure les faux positifs sur des cas réels avant de l'activer (`SEMANTIC_CACHE=shadow` puis `on`).
- Table `semantic_cache` (clé, vecteur, réponse, expiration, nombre de hits).
- Gain attendu : surtout les questions d'accueil répétées (« comment je demande un congé ? »). À l'effectif actuel le gain en jetons sera faible ; le vrai bénéfice est la latence (réponse en moins d'une seconde). Je ne chiffre pas plus sans mesure.

## 4. Lot 3 : recherche sur Internet

### Risque central
Une requête de recherche **sort de l'entreprise** : c'est un canal d'exfiltration (« cherche sur le web le contenu de ce message interne »). Les résultats sont une **entrée non fiable** (injection). Règle du dépôt (§4.2) : jamais une lecture interne agrégée sur le même agent qu'une écriture externe.

### Construction
- **Nouvel agent `researchAgent`**, qui n'a que l'outil `searchWeb`. Il ne porte ni lecture interne, ni envoi : une injection ne peut rien exfiltrer ni rien exécuter. Routé par des termes comme « cherche sur internet », « actualité », « que dit le web ».
- `searchWeb(query)` : la requête est **assainie par le code** avant de partir (adresses email, identifiants Slack, numéros et noms de personnes de l'annuaire retirés ; refus si la requête est trop longue ou ressemble à un copier-coller de message). Résultats : 5 au plus, titre, extrait, domaine ; **liste de domaines bloqués** et option de liste blanche dans le code (`WEB_SEARCH_ALLOWED_DOMAINS`) ; texte de résultat sous la bannière `[UNTRUSTED EXTERNAL DATA]`, tronqué, sans lien cliquable hors liste blanche (garde de sortie existante).
- La réponse doit **citer ses sources** (domaine et titre) ; la phrase de couverture dit « d'après N résultats ».
- **Droits** : réservé aux niveaux `full` et `recruiter` au départ (décision à confirmer). Plafond de requêtes par jour et par personne ; journal d'audit (requête assainie, domaine des résultats).
- **Fournisseur** : un port `WebSearchProvider` et un adaptateur. Les deux candidats sont Brave Search API et Tavily (le second annonce un filtrage d'injection, à ne pas croire sur parole). Les tarifs trouvés ne sont pas vérifiés : à lire sur la page officielle avant de s'engager. **Nécessite une clé API** que tu devras créer.
- Interrupteur `WEB_SEARCH=on`, éteint par défaut.

## 5. Lot 4 : RAG avancé sur les documents

Reprend le plan du 2026-12-23 (embedding local `Xenova/multilingual-e5-small`, table `attachment_chunks`, plusieurs documents, droits document par document) et y ajoute :

- **Recherche hybride** : les passages sont aussi indexés en texte (FTS5 de SQLite, déjà utilisé par la base de connaissance), puis les deux classements sont fusionnés par **RRF (k = 60)**. Les mots exacts (numéro de clause, sigle, nom propre) que les vecteurs ratent sont rattrapés.
- **Découpage selon la structure** : coupure sur les titres et paragraphes d'abord ; chaque passage garde son titre de section.
- **Contexte du passage (« contextual retrieval »), sans modèle** : on préfixe chaque passage de « titre du document > titre de section » avant de l'indexer. La variante où un modèle écrit le contexte est écartée au départ (coût en jetons à l'ingestion, quota journalier).
- **Reranker** : 20 candidats fusionnés, un modèle croisé local réordonne et garde 4. Candidat à tester : un reranker multilingue léger au format ONNX. **À mesurer avant adoption** : gain de rappel contre mémoire et latence supplémentaires. Si le gain est faible, on s'en passe.
- **Citations** : chaque passage porte « Document 1, section X » ; le modèle doit les reprendre.
- **Jeu d'évaluation** : 30 questions sur 3 documents de test, mesure de rappel à 4 passages avant et après chaque étape (lecture par tranches actuelle, vecteurs seuls, hybride, hybride plus reranker). Aucune étape n'est gardée sans gain mesuré.
- **Extension prévue, pas dans ce lot** : brancher les documents de l'entreprise (Drive, lot D des connecteurs) sur le même index.

## 6. Ordre et dépendances

1. **Lot 4 étape 1** (embedding local, découpage, table, lecture par recherche) : produit le modèle local et le code de similarité que le cache réutilise.
2. **Lot 4 étape 2** (hybride, citations, évaluation, reranker si gain).
3. **Lot 1** (moteur de relances, puis règles une à une, en mode essai d'abord).
4. **Lot 2** (cache en mode ombre, puis activation après 7 jours de mesure).
5. **Lot 3** (agent de recherche web, quand la clé existe).

Deux tables nouvelles au minimum en production (`attachment_chunks`, `proactive_log`), plus `semantic_cache`. Chacune demandera ton accord avant d'être appliquée, et le déploiement le sien.

## 7. Ce que je ne fais pas, et pourquoi

- Pas d'envoi automatique d'email à un candidat sans « oui », à part les rappels déjà en place.
- Pas de cache des réponses qui touchent une personne, un dossier ou une date.
- Pas de recherche web sur un agent qui lit des données internes ou qui envoie.
- Pas de nouvel agent conversationnel « coach » tant que les règles de relance n'ont pas montré leur utilité.

## 8. Décisions à prendre

1. Moteur de recherche web : **Brave** ou **Tavily** (clé à créer, requêtes assainies envoyées à ce tiers).
2. Relances automatiques : le plafond de 2 messages par personne et par jour et les heures 8 h à 18 h te conviennent-ils ?
3. Reranker local : on le **mesure** avant de l'adopter (recommandé), ou on l'exclut d'emblée ?
4. Cache : démarrage en **mode ombre pendant 7 jours** (recommandé) ou activation directe ?
5. Recherche web : réservée aux niveaux `full` et `recruiter`, ou ouverte à tous ?

## Sources

- [Moveworks : agents ambiants](https://www.moveworks.com/us/en/resources/blog/what-is-an-ambient-agent)
- [VentureBeat : Writer, agents qui agissent sans invite](https://venturebeat.com/technology/writer-launches-ai-agents-that-can-act-without-prompts-taking-on-amazon-microsoft-and-salesforce)
- [Slack : agents IA proactifs](https://slack.com/blog/productivity/proactive-ai-agents-definition-core-components-and-business-value)
- [Salesforce : agent de service aux employés](https://www.salesforce.com/blog/employee-service-agent/)
- [Workday : agents IA pour les RH](https://blog.workday.com/en-us/posts/ai-agents-for-hr-top-use-cases-and-examples.html)
- [Moveworks : agents pour l'onboarding](https://www.moveworks.com/us/en/resources/blog/ai-agents-for-onboarding)
- [Redis : concepts de LangCache](https://redis.io/docs/latest/develop/ai/langcache/concepts/)
- [vCache : cache sémantique vérifié](https://arxiv.org/html/2502.03771v5)
- [MeanCache](https://arxiv.org/pdf/2403.02694)
- [Context7 : API de recherche et injection de prompt](https://context7.com/guides/prompt-injection-safe-search-api)
- [Brave : meilleures API de recherche pour l'IA](https://brave.com/learn/best-search-api-2026)
- [Chunking pour le RAG (arXiv)](https://arxiv.org/pdf/2504.19754)
- [freeCodeCamp : contexte et recherche hybride](https://freecodecamp.org/news/how-contextual-embeddings-and-hybrid-search-fix-retrieval-failures)
- [TREC RAG 2026 (arXiv)](https://arxiv.org/pdf/2611.16425)
