# Feature `attachment`

> Décisions de conception, écrites le 2026-12-01 avec le code (feature neuve : rien n'a été extrait).
> Périmètre : `src/features/attachment/`
> Spécification : `docs/superpowers/specs/2026-12-01-lecture-documents-design.md`
>
> Chaque entrée est ancrée sur la **déclaration** qu'elle commente, jamais sur un numéro de ligne.

⚠️ **État au 2026-12-01 : TRANCHES 1, 2 ET 3 — LE CHEMIN EST CÂBLÉ DE BOUT EN BOUT, ET NON DÉPLOYÉ.** Un
PDF, un DOCX ou un `.md` déposé en DM (ou dans un fil engagé) est téléchargé côté serveur, lu, enregistré
dans `attachment_texts`, puis confié à `documentReaderAgent`. Rien de tout cela n'est en production : il faut
d'abord appliquer `scripts/ddl/attachment-texts.sql`, ajouter le scope `files:read` à l'app Slack **et la
réinstaller**, puis déployer. Sans le scope, Slack répond une page de connexion HTML avec un statut 200 :
l'adaptateur la reconnaît et rend `missing_scope`, ce que la personne lit comme « je n'ai pas le droit de
télécharger les fichiers ».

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
longueur du document — verrouillé par `tests/unit/attachment/read-attachment.test.ts`. FLOOR mesuré le 2026-12-01 (ratio 3,5, comme les autres agents) : **788 jetons** (701 d'instructions + 87
d'outil), le plus léger des cinq agents — l'outil unique et les instructions courtes le permettent. Le plafond de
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

## `features/attachment/domain/services/file-intake.ts`

**Avant `export function classifyFiles(files: readonly SlackFileInfo[] | undefined): FileIntake {`**

Décide, depuis la seule charge utile de l'événement et AVANT tout téléchargement, ce qu'on fait d'un message
qui porte des fichiers : `none`, `accepted`, `unsupported`, `too_large`, `multiple`. Le filtre porte sur
l'EXTENSION et la taille annoncée, et rien d'autre : c'est un tri bon marché qui évite de télécharger ce qu'on
refusera de toute façon. La vérité sur le type est la **signature du contenu**, contrôlée après le
téléchargement (`detectAttachmentKind`). Un seul fichier à la fois : plusieurs fichiers dans un message
rendent `multiple`, parce que « le dernier document de la conversation » doit rester une phrase sans
ambiguïté. Une taille absente est traitée comme excessive, jamais comme nulle.
Ce prédicat est la source UNIQUE du court-circuit `file_attachment` ET du miroir `isAnsweredWithoutModel`
(`isAcceptedUpload`) : un fichier accepté coûte du budget modèle, un fichier refusé n'en coûte pas, et les
deux côtés ne peuvent plus diverger.

## `features/attachment/infrastructure/services/slack-file-downloader.ts`

**Avant `export async function downloadSlackFile(`**

Le téléchargement se fait **côté serveur**, jamais par le modèle, et le jeton du bot ne part que vers
`files.slack.com` (`isSlackFileUrl` : https, hôte exact, sans identifiants — `files.slack.com.evil.com` est
refusé). Pas de suivi de redirection (`redirect: 'manual'`) : une redirection vers un autre hôte emporterait
l'en-tête d'autorisation, donc tout 3xx est un échec. Le plafond de 5 Mio porte sur les octets REÇUS et pas
seulement sur la taille annoncée : un `size` menteur ne doit rien ouvrir. Une réponse `text/html` avec statut
200 est la façon dont Slack signale l'absence du scope `files:read` ; elle est rendue `missing_scope` au lieu
d'être passée à un extracteur qui répondrait « fichier abîmé ».

## `features/attachment/application/services/ingest-attachment.ts`

**Avant `export async function ingestAttachment(`**

Télécharge, vérifie la signature, extrait, enregistre — dans cet ordre, et chaque refus est TYPÉ
(`FileIngestFailure`) pour que la réponse puisse dire pourquoi. Rien n'est écrit tant que l'extraction n'a pas
réussi : un PDF scanné ne laisse aucune ligne vide « lue ». Le nom de fichier stocké est dérivé par liste
blanche (`storedFilename`) et ne sort jamais vers le modèle. Le texte est plafonné à 60 000 caractères
(`capForStorage`) et le troncage est RENDU, pas avalé.

## `features/attachment/application/services/attachment-turn.ts`

**Avant `export async function prepareAttachmentTurn(`**

Le seul point où le handler Slack rencontre cette feature, sous la forme d'une fonction injectée
(`AttachmentTurnPort`) : le handler n'importe aucune infrastructure d'`attachment`, ce que la règle de
dépendance entre features exige. Sans port câblé, un fichier accepté reçoit une réponse honnête (« cette
fonction n'est pas active ici »), jamais un silence. Un message sans texte reçoit une demande par défaut
(`DEFAULT_DOCUMENT_REQUEST`) écrite par le serveur : sans elle, `no_textual_content` répondrait « je ne lis
que le texte » à quelqu'un qui vient d'envoyer un document.

## `features/notification/infrastructure/handlers/attachment/admit-turn.ts`

**Avant `export async function admitTurn(`**

Rassemble les trois gestes qui précèdent l'appel de modèle : tracer le message, lire le document joint,
débiter le budget modèle. L'ordre compte : la lecture précède le débit, parce qu'un refus ou un échec de
lecture ne coûte aucun jeton et ne doit donc pas consommer le plafond quotidien. Le routage vers
`documentReaderAgent` est STRUCTUREL (`forcedAgentId`), pas lexical : un document déposé n'a pas de mot-clé
à reconnaître, et le routage collant fait ensuite suivre les questions de suite. Le fichier vit dans un
sous-dossier pour ne pas aggraver le décompte du dossier `handlers/` (ADR-008).
⚠️ **Limite connue** : l'oubli (« oublie ce que je t'ai dit ») emporte les documents de la personne via
`withAttachmentErasure`, mais seulement dans le chemin DM, comme l'archive de connaissance ; en fil de canal,
les documents ne sont retirés que par l'expiration de 30 jours.

**Avant `async function keepFileForInterview(`**

Une demande d'entretien accompagnée d'un fichier n'est PAS un document à lire : la phrase est reconnue par
le routage (`explainRoute` rend `recruitmentAgent`), pas par une seconde liste de mots. Sans cette
exception, le fichier faisait basculer le tour vers `documentReaderAgent`, qui ne sait rien du recrutement
et répondait « Je ne peux pas répondre à cette demande » (constaté le 2026-12-19). Le tour n'est plus forcé :
le routeur habituel décide, donc le modèle d'embedding reprend la main. Un fichier refusé (type, taille,
nombre) reçoit la même réponse que partout ailleurs, plutôt qu'un silence.
