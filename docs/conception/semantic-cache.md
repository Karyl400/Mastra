# Cache sémantique

Plan et raisons de départ : `docs/plans/2026-12-24-proactivite-cache-web-rag.md` §3 et
`docs/plans/2026-12-24-cache-semantique-realisation.md`. Éteint tant que `SEMANTIC_CACHE` est absent.

## `features/semantic-cache/domain/services/cache-policy.ts`

**Avant `export const SIMILARITY_THRESHOLD = 0.92;`**

Seuil de départ prudent. Un seuil seul n'est pas une garantie : la marge sur le deuxième meilleur,
la vérification des faits et l'admission à l'écriture existent parce que deux questions voisines
au sens du vecteur peuvent demander des réponses opposées (« peut-on… » et « ne peut-on pas… »).
Le mode `shadow` sert à mesurer sur de vraies questions avant de rien servir.

**Avant `export function semanticCacheMode(env: NodeJS.ProcessEnv = process.env): SemanticCacheMode {`**

Toute valeur inconnue vaut `off` : une faute de frappe sur la variable doit éteindre le cache, pas
l'allumer.

## `features/semantic-cache/domain/services/cache-admission.ts`

**Avant `export function admissionRefusal(input: AdmissionInput): AdmissionRefusal | undefined {`**

Liste fermée des raisons de ne PAS écrire. Une réponse mise en cache pour une personne peut être
fausse ou indiscrète pour une autre : seules les réponses publiques et intemporelles entrent.
Un tour qui a appelé un outil n'est jamais admis (sa réponse dépend d'une donnée lue), ni une trace
d'outil illisible (`null` n'est pas « zéro appel »). Un fil déjà engagé est refusé : une question de
suivi (« et pour le deuxième ? ») n'a de sens que dans son fil.

## `features/semantic-cache/domain/services/admission-signals.ts`

**Avant `export function hasDate(text: string): boolean {`**

La date est cherchée dans le texte AVANT retrait de la ponctuation : « 12/03 » devient « 12 03 »
une fois normalisé et n'était jamais vu (défaut trouvé par le test d'admission).

## `features/semantic-cache/domain/services/match-decision.ts`

**Avant `export function decideMatch(question: string, scored: readonly ScoredCandidate[]): MatchDecision {`**

Quatre refus possibles, chacun nommé pour le journal du mode ombre. L'ambiguïté se mesure contre
le meilleur voisin dont la RÉPONSE diffère : deux paraphrases de la même question portent la même
réponse et ne rendent rien ambigu.

## `features/semantic-cache/domain/services/match-verification.ts`

**Avant `export function sameFacts(asked: string, cached: string): boolean {`**

Mêmes nombres, mêmes noms propres, mêmes négations. Le premier mot d'une phrase est ignoré pour
les noms propres (la majuscule initiale n'en désigne pas un).

## `features/semantic-cache/application/services/lookup-cached-answer.ts`

**Avant `export async function lookupCachedAnswer(`**

Deux étages. L'exact (texte normalisé identique) ne calcule aucun vecteur. Une panne de
l'embedder rend `embed_failed` : le message de la personne n'est jamais bloqué par le cache.

## `features/semantic-cache/application/services/semantic-cache.ts`

**Avant `export function makeSemanticCache(options: SemanticCacheOptions): SemanticCache {`**

La clé (agent, niveau d'accès, génération) est calculée ici et nulle part ailleurs. La génération
vient de `SEMANTIC_CACHE_GENERATION` puis `APP_VERSION` : ce n'est PAS une empreinte des consignes
de l'agent (le plan le disait), c'est un numéro à changer à la main après toute modification d'une
consigne. La durée de vie de 24 h borne l'oubli.

## `features/notification/infrastructure/handlers/cache/semantic-cache-step.ts`

**Avant `export async function probeCache(`**

Seul point qui SERT une réponse en cache. En `shadow`, la réponse trouvée est gardée dans l'état du
tour pour être comparée à la vraie ; rien n'est servi. Toute erreur est avalée en `warn`.

## `features/notification/infrastructure/handlers/cache/cache-turn.ts`

**Avant `export function recordCacheEvent(self: SlackHandlerInternals, details: Record<string, unknown>) {`**

Le journal `SEMANTIC_CACHE` ne reçoit jamais le texte d'une question ou d'une réponse : seulement
l'issue, la similarité, la raison d'un refus, le recouvrement des mots entre la réponse en cache et
la vraie. C'est ce recouvrement qui permet de compter les faux positifs en mode ombre.
