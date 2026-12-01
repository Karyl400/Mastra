# Feature `attachment`

> Décisions de conception, écrites le 2026-12-01 avec le code (feature neuve : rien n'a été extrait).
> Périmètre : `src/features/attachment/`
> Spécification : `docs/superpowers/specs/2026-12-01-lecture-documents-design.md`
>
> Chaque entrée est ancrée sur la **déclaration** qu'elle commente, jamais sur un numéro de ligne.

⚠️ **État au 2026-12-01 : TRANCHES 1 ET 2.** L'agent, l'outil, le dépôt (Drizzle + doublure), la purge
au cron et les **extracteurs PDF/DOCX/Markdown** existent ; l'agent est câblé dans `src/mastra/index.ts`, les
extracteurs ne le sont pas encore (ils n'ont pas d'appelant : `verify:bundle` ne les a donc jamais vus).
**Rien ne le rend encore atteignable** : pas de téléchargement Slack, pas de routage, pas d'écriture dans
`attachment_texts`, et `forget()` ne couvre pas encore cette table. L'agent est enregistré mais n'est routé par personne.
La table doit être créée par `scripts/ddl/attachment-texts.sql` **avant** tout déploiement.

---

## `features/attachment/domain/services/reader-tool-quarantine.ts`

**Avant `export function assertOnlyReaderTools(toolNames: readonly string[]): void {`**

`documentReaderAgent` lit un contenu non fiable : un document que n'importe qui peut avoir écrit. La
quarantaine est ici une **liste d'AUTORISÉS** (`readAttachment` seul), et non une liste d'interdits comme
pour `recruitmentAgent` (préfixes `find|get|list|read|search`). La raison est dans le nom de l'outil :
`readAttachment` commence par `read`, donc la règle du recrutement le refuserait, et pour cet agent
c'est l'inverse qui compte — rien d'AUTRE que la lecture. Un outil d'envoi, de génération, d'invitation
ou de lecture agrégée formerait la triade données privées + contenu non fiable + sortie externe
(`PLAN-ARCHITECTURE.md` §4.2). Une liste d'interdits aurait laissé passer tout outil futur au nom
imprévu ; une liste d'autorisés l'arrête par défaut. L'erreur est levée à la construction de l'agent,
donc au chargement du module (démarrage à froid sur Vercel), et `verify:bundle` — qui importe
réellement `index.mjs` — l'attrape avant le déploiement.

## `features/attachment/application/tools/read-attachment.ts`

**Avant `export function makeReadAttachment(deps: ReadAttachmentDeps) {`**

L'entrée ne porte **aucun identifiant ni URL** : le seul champ produit par le modèle est `part`, le
numéro de tranche. Le document visé est le plus récent de la conversation, résolu côté serveur par
`deriveConversationId` — même règle que la mémoire et le routage collant, écrite une seule fois. Un
identifiant demandé au modèle est un identifiant qu'il peut inventer (leçon de `generateDocument.revises`).

Le **nom de fichier ne sort jamais** vers le modèle : il est contrôlé par celui qui dépose le document, et
c'est un vecteur d'injection aussi bon que le contenu. Le résultat ne rend que `kind`, `part`, `parts` et
le texte.

Le texte est rendu **sous la bannière `[UNTRUSTED EXTERNAL DATA]`**, et la phrase de couverture
(« Partie X sur Y ») est placée **avant** la bannière, hors d'elle : à l'intérieur, la directive de
données non fiables la dévaluerait (leçon de la couverture des extraits de canaux, où un champ séparé
avait été ignoré sous deux noms différents).

Droit de lecture : son propre document toujours ; celui d'autrui au niveau `full`, par la règle unique
`mayReadOthersPrivateNotes`. Le refus tombe avant toute lecture du texte.

⚠️ **Coût en jetons.** Un tool-result est réémis à chaque aller-retour suivant. La tranche est donc
plafonnée (`CHUNK_CHARS` = 6 000, ≈ 1 700 jetons au ratio du dépôt) et sa taille ne dépend pas de la
longueur du document — verrouillé par `tests/unit/attachment/read-attachment.test.ts`. Le plafond de
6 000 est une valeur de départ **non mesurée en production** : Groq limite à 8 000 jetons par minute.

## `features/attachment/domain/ports/attachment-text.repository.ts`

**Avant `export interface AttachmentTextRepository {`**

Le texte lu est **conservé** (décision du propriétaire, 2026-12-01), ce qui permet les questions de suite :
la mémoire conversationnelle ne stocke que du texte de messages, le contenu d'un document n'est plus dans
la fenêtre du modèle au tour suivant. Conservation = obligation de retrait, donc l'expiration vit au
**port**, dès la première version, sur le modèle d'ADR-007 : `pruneExpired` rend un COMPTE (appelé par le
cron quotidien, via `pruneAttachmentTexts`, qui rend `null` et non `0` sur échec) et `forgetOwner` emporte
les lignes d'une personne. `findLatest` ne rend jamais une ligne expirée, même si la purge n'a pas tourné.
Le contrat est vérifié sur les DEUX implémentations, la Drizzle contre une vraie base libsql.
La durée (`ATTACHMENT_TEXT_TTL_MS`, 30 jours) est une **proposition à trancher**, pas une décision.
La table `attachment_texts` est déclarée dans `schema-knowledge.ts` : le dossier `database/` dépasse déjà
la limite de fichiers, et un fichier de schéma de plus aurait aggravé l'écart consigné (ADR-008).

## `features/attachment/domain/services/content-signature.ts`

**Avant `export function detectAttachmentKind(bytes: Uint8Array, filename: string): AttachmentKind | null {`**

La **signature du contenu décide**, jamais l'extension ni le type MIME annoncé. Un PDF se reconnaît à
`%PDF-`, quel que soit son nom. Une archive ZIP n'est acceptée comme DOCX que si elle SE DIT `.docx` :
`xlsx` et `zip` sont aussi des archives ZIP. Le Markdown est du texte UTF-8 sans octet nul. Tout le reste
— un exécutable renommé `.pdf` comprend — est refusé. Ceci ne vérifie pas le contenu d'une archive : la
protection contre les archives piégées (taille décompressée) appartient à l'extracteur, tranche suivante.

## `features/attachment/application/services/untrusted-document.ts`

**Avant `export function wrapDocumentText(text: string, preface: string): string {`**

Session de délimiteurs PROPRE à cette feature, distincte de celle des extraits de canaux : les deux
n'ont aucune raison de partager un marqueur, et une session partagée ferait dépendre l'intégrité de l'un
de l'autre. La fonction ne peut pas échouer en silence : un faux délimiteur dans le document lève
`SecurityBlockError`.

## `features/attachment/domain/services/zip-inspection.ts`

**Avant `export function inspectZip(bytes: Uint8Array): ZipSummary | null {`**

Lecture du **répertoire central** d'une archive ZIP, sans rien décompresser : nombre d'entrées, somme des
tailles DÉCLARÉES, noms. C'est ce qui permet de refuser une archive piégée (un DOCX de 100 Ko qui se
décompresse en 30 Mio) **avant** que `mammoth` ne l'inflate. La somme déclarée est une borne fiable parce
que `jszip`, qui sert `mammoth`, lève sur toute taille déclarée qui ne correspond pas aux octets réellement
produits. Une archive ZIP64, tronquée ou sans répertoire central rend `null`, traité comme non sûr.
⚠️ Ceci protège la MÉMOIRE de la décompression, pas le temps de calcul de `pdfjs` sur un PDF piégé : pour
les PDF, seuls la taille du fichier (5 Mio) et le plafond de pages (100) bornent le travail.

## `features/attachment/infrastructure/services/docx-text-extractor.ts`

**Avant `export async function extractDocxText(bytes: Uint8Array): Promise<ExtractionResult> {`**

Les bibliothèques sont **`unpdf` 1.9.1 et `mammoth` 1.13.0, épinglées exactement**, et le choix tient à une
contrainte de plateforme : `unpdf` 2.x déclare `engines.node >= 24`, or le runtime de la fonction est forcé
à `nodejs22.x` par `fix-vercel-output.js` — une version 2.x aurait été acceptée par le build (Node 24)
et aurait pu casser à l'exécution. La 1.9.1 n'a aucune dépendance et vise Node ≥ 22. Mesuré sur des fichiers
produits par les renderers du dépôt : PDF 83 ms, DOCX 19 ms, accents conservés. Le refus est TYPÉ
(`no_text`, `unreadable`, `too_many_pages`, `archive_unsafe`) pour que la réponse puisse dire pourquoi, au lieu
de prétendre avoir lu : un PDF scanné rend `no_text`, jamais un texte vide présenté comme lu.
⚠️ `npm run audit:gate` a signalé `cross-spawn` comme avis NOUVEAU le jour de l'ajout : il vient de
`@mastra/core → execa`, pas de ces deux paquets, et n'a pas été accepté dans la liste du garde-fou.
