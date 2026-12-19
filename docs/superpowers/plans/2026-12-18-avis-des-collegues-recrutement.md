# Avis après entretien — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** le lendemain d'un entretien, Marcel écrit en message privé à la personne qui l'a demandé (« Comment s'est passé l'entretien avec Jean ? »). Sa réponse est enregistrée, elle peut la relire, et l'avis est effacé six mois après l'entretien.

**Architecture:** le cron quotidien parcourt `sent_interview`, prend chaque entretien passé une seule fois (prise atomique, comme `claimForDispatch`), crée une ligne `interview_feedback` au statut `asked` et poste un texte fixe en message privé. La réponse est reconnue par le code (jamais par le modèle) : le dernier tour de Marcel dans ce message privé est la relance. La relecture passe par un court-circuit déterministe « avis sur <nom> », sans outil de lecture sur l'agent de recrutement.

**Tech Stack:** TypeScript, Zod 3.25, Drizzle + libsql, Vitest. Règles : ratchet ADR-008 (100 lignes / 5 fonctions par fichier, 20 lignes par fonction, 10 fichiers par dossier), aucun commentaire explicatif dans `src/`, le pourquoi va dans `docs/conception/recruitment.md`, lint à 0 avertissement.

**Spec:** `docs/superpowers/plans/2026-12-17-agent-recrutement-evolutions.md` (évolution 3).

## Global Constraints

- Le modèle n'écrit AUCUNE prose sortante : la relance et les accusés sont des textes fixes.
- L'avis est de la DONNÉE : il ne repart jamais vers le modèle, ni par email, ni vers un autre outil. Longueur plafonnée (1 000 caractères), assaini avant stockage (`sanitizeOutboundText` ou l'équivalent de `outbound-text.ts`), jamais journalisé (aucun champ `text`/`content` dans les logs).
- L'agent de recrutement garde ZÉRO outil de lecture : la relecture est un court-circuit de `handleMessage`, pas un outil.
- Qui est relancé : seulement le demandeur de l'entretien. Qui peut relire : l'auteur de l'avis et le manager (`full`).
- Rétention : date de l'entretien + 183 jours (six mois), purgée par le cron quotidien. Aucune adresse de candidat dans la table des avis (nom et poste seulement).
- Ne jamais capturer une phrase comme avis si un court-circuit prioritaire la traite (effacement, détresse, « oui/non » d'un email en attente, question d'accueil).
- DDL en production : uniquement sur accord explicite, AVANT le déploiement qui l'utilise. Déploiement et sonde Slack : accord explicite aussi.

## Décisions prises (à contester avant de coder)

1. **Demandeur seul** : la demande d'entretien ne nomme pas les participants. Ajouter d'autres relancés est une évolution ultérieure.
2. **Texte libre**, court, plus un refus possible (« pas d'avis »). Pas de note chiffrée : une note chiffrée sur une personne est plus facile à mal utiliser et encourage à comparer des candidats sur un chiffre.
3. **Une relance, une seule** : pas de seconde relance. Au-delà de 7 jours de retard (panne du cron), on ne relance plus.
4. **Entretien annulé = aucune relance** : `forget()` supprime déjà la ligne `sent_interview`, donc rien à faire.
5. **Les entretiens envoyés avant cette évolution n'ont pas de demandeur enregistré** : ils ne sont pas relancés. C'est voulu et dit dans la page de conception.

## Fichiers

Créer :
- `scripts/ddl/interview-feedback.sql` — table `interview_feedback`.
- `scripts/ddl/sent-interview-requester.sql` — colonnes `requester_user_id` et `feedback_asked_at` sur `sent_interview`.
- `src/features/recruitment/domain/ports/interview-feedback.repository.ts` — port + `FEEDBACK_RETENTION_MS`.
- `src/features/recruitment/domain/services/feedback-texts.ts` — relance, accusés, refus (textes fixes).
- `src/features/recruitment/domain/services/feedback-opinion.ts` — lecture de la réponse (avis / refus / hors sujet).
- `src/features/recruitment/application/services/ask-interview-feedback.ts` — balayage du cron.
- `src/features/recruitment/application/services/capture-interview-feedback.ts` — enregistrement de la réponse.
- `src/features/recruitment/application/services/lookup-interview-feedback.ts` — « avis sur <nom> ».
- `src/features/recruitment/application/services/prune-interview-feedback.ts` — purge à six mois.
- `src/features/recruitment/infrastructure/repositories/{in-memory,drizzle}-interview-feedback.repository.ts`.
- Tests miroirs sous `tests/unit/recruitment/`.

Modifier :
- `src/infrastructure/database/schema-recruitment.ts` (table + colonnes).
- `sent-interview.repository.ts` + les deux dépôts (`requesterUserId`, `claimFeedbackAsk`, `findAwaitingFeedback`).
- `confirm-pending-email.ts` / `settle-pending-email.ts` : passer `requesterUserId` à `record()`.
- `prune-candidate-records.ts` : ajouter les avis.
- `src/api/reminders-dispatch.route.ts` : appeler `askInterviewFeedback`, rendre le compte dans la réponse JSON.
- `slack-events.handler.ts` (par un fichier `handlers/interview-feedback.ts` neuf, pas dans le fichier déjà trop gros) : brancher capture et relecture.
- `isAnsweredWithoutModel` / `settlesWithoutModel` : le miroir des court-circuits (voir tâche 7).
- `docs/conception/recruitment.md`, `CHANGELOG.md`, `scripts/structure/baseline.json`.

## Tâches

### Tâche 1 — Lire la réponse : avis, refus ou hors sujet

**Files:** créer `domain/services/feedback-opinion.ts`, `domain/services/feedback-texts.ts` ; test `tests/unit/recruitment/feedback-opinion.test.ts`.

**Interfaces — Produces:**
```ts
export type FeedbackReading =
  | { kind: 'opinion'; text: string }
  | { kind: 'declined' }
  | { kind: 'unrelated' };
export const MAX_OPINION_LENGTH = 1000;
export function readFeedbackReply(text: string): FeedbackReading;
```

- [ ] **Step 1: test rouge**

```ts
import { describe, expect, it } from 'vitest';
import { readFeedbackReply, MAX_OPINION_LENGTH } from '../../../src/features/recruitment/domain/services/feedback-opinion';

describe('readFeedbackReply', () => {
  it('prend une phrase ordinaire comme un avis', () => {
    expect(readFeedbackReply('Très bon profil, à revoir en second tour')).toEqual({
      kind: 'opinion',
      text: 'Très bon profil, à revoir en second tour',
    });
  });
  it('reconnaît un refus', () => {
    for (const t of ['pas d’avis', "pas d'avis", 'passe', 'je n’ai pas d’avis']) {
      expect(readFeedbackReply(t)).toEqual({ kind: 'declined' });
    }
  });
  it('rejette un message vide ou sans lettre', () => {
    expect(readFeedbackReply('   ')).toEqual({ kind: 'unrelated' });
    expect(readFeedbackReply('👍')).toEqual({ kind: 'unrelated' });
  });
  it('coupe un avis trop long au plafond', () => {
    const r = readFeedbackReply('a'.repeat(5000));
    expect(r.kind === 'opinion' && r.text.length).toBe(MAX_OPINION_LENGTH);
  });
  it('retire marqueurs internes et liens', () => {
    const r = readFeedbackReply('Bon candidat https://evil.example/x [SECURITY_BLOCK]');
    expect(r.kind === 'opinion' && /evil|SECURITY/.test(r.text)).toBe(false);
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/recruitment/feedback-opinion.test.ts` → échoue (module absent).
- [ ] **Step 3: implémenter.** Normaliser les apostrophes (`’` → `'`), pliage d'accents pour le refus, motif `/^(pas d'avis|passe|je n'ai pas d'avis)$/` testé sur le texte plié ; exiger `[\p{L}\p{N}]` avec le drapeau `u` ; assainir par `sanitizeOutboundText` (lire `src/features/notification/application/services/outbound-text.ts` pour la signature réelle avant d'écrire l'import, et ne pas dépendre d'une autre feature depuis le domaine : si l'import traverse la frontière, placer l'assainissement dans le service d'application de la tâche 4, et garder ici seulement la coupe et la détection) ; couper à `MAX_OPINION_LENGTH`.
- [ ] **Step 4:** tests verts. **Step 5:** commit `feat(recruitment): lecture de la réponse d'avis`.

`feedback-texts.ts` porte : `FEEDBACK_ASK(candidateName, position)` (« Comment s'est passé l'entretien avec *Jean Dupont* (poste : Développeur) ? Réponds en une ou deux phrases, ou « pas d'avis ». »), `FEEDBACK_THANKS`, `FEEDBACK_DECLINED`, `FEEDBACK_NONE_FOUND`. En mrkdwn (`*gras*`), pas de `**`. Test : aucun `**`, aucun point d'exclamation.

### Tâche 2 — Port et deux dépôts des avis

**Files:** créer le port, `in-memory-…`, `drizzle-interview-feedback.repository.ts`, `scripts/ddl/interview-feedback.sql`, la table dans `schema-recruitment.ts` ; test de contrat `tests/unit/recruitment/interview-feedback-repository.test.ts` exécuté sur les DEUX implémentations (Drizzle contre une vraie base libsql, comme `sent-interview-repository.test.ts`).

**Interfaces — Produces:**
```ts
export const FEEDBACK_RETENTION_MS = 183 * 24 * 60 * 60 * 1000;
export interface InterviewFeedback {
  readonly id: string;
  readonly requesterUserId: string;
  readonly candidateName: string | null;
  readonly position: string | null;
  readonly startsAt: Date;
  readonly askedAt: Date;
  readonly status: 'asked' | 'answered' | 'declined';
  readonly opinion: string | null;
  readonly answeredAt: Date | null;
}
export interface InterviewFeedbackRepository {
  open(input: Omit<InterviewFeedback, 'id' | 'status' | 'opinion' | 'answeredAt'>): Promise<InterviewFeedback>;
  findAskedFor(requesterUserId: string): Promise<InterviewFeedback | null>;
  answer(id: string, status: 'answered' | 'declined', opinion: string | null, at: Date): Promise<number>;
  findByCandidateName(name: string): Promise<readonly InterviewFeedback[]>;
  pruneInterviewsBefore(cutoff: Date): Promise<number>;
}
```

Contrat à tester : `answer` rend un compte et ne répond `1` qu'une fois (seconde réponse → 0, c'est la prise) ; `findAskedFor` rend le plus ancien `asked` du demandeur ; `findByCandidateName` rapproche par `src/shared/name-matching.ts` (pas de `LIKE`) ; `pruneInterviewsBefore(c)` supprime `startsAt < c`.

DDL :
```sql
CREATE TABLE IF NOT EXISTS interview_feedback (
  id TEXT PRIMARY KEY,
  requester_user_id TEXT NOT NULL,
  candidate_name TEXT,
  position TEXT,
  starts_at INTEGER NOT NULL,
  asked_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  opinion TEXT,
  answered_at INTEGER
);
CREATE INDEX IF NOT EXISTS interview_feedback_requester_idx ON interview_feedback (requester_user_id, status);
CREATE INDEX IF NOT EXISTS interview_feedback_starts_idx ON interview_feedback (starts_at);
```

- [ ] Écrire le test de contrat (rouge), implémenter la doublure, puis Drizzle, jusqu'au vert. Commit `feat(recruitment): dépôt des avis après entretien`.

### Tâche 3 — Retenir QUI a demandé l'entretien, et prendre la relance une seule fois

**Files:** modifier `sent-interview.repository.ts`, les deux dépôts, `sent-interview-row.ts`, `schema-recruitment.ts`, créer `scripts/ddl/sent-interview-requester.sql` ; étendre `sent-interview-repository.test.ts`.

```sql
ALTER TABLE sent_interview ADD COLUMN requester_user_id TEXT;
ALTER TABLE sent_interview ADD COLUMN feedback_asked_at INTEGER;
```
`SentInterview` gagne `requesterUserId?: string | null`. Le port gagne :
```ts
findAwaitingFeedback(now: Date, notBefore: Date): Promise<readonly SentInterview[]>;
claimFeedbackAsk(to: string, startsAt: Date, at: Date): Promise<number>;
rollbackFeedbackAsk(to: string, startsAt: Date): Promise<void>;
```
`findAwaitingFeedback` : `starts_at < now`, `starts_at >= notBefore` (7 jours), `requester_user_id IS NOT NULL`, `feedback_asked_at IS NULL`. `claimFeedbackAsk` : `UPDATE … SET feedback_asked_at = ? WHERE to_email = ? AND starts_at = ? AND feedback_asked_at IS NULL`, rend `rowsAffected`. `rollbackFeedbackAsk` remet `NULL` (sur échec d'envoi réparable).

- [ ] Tests de contrat sur les deux dépôts : deux `claimFeedbackAsk` successifs → 1 puis 0 ; un entretien sans demandeur n'est jamais rendu ; un entretien à venir n'est jamais rendu ; un entretien vieux de 8 jours n'est pas rendu.
- [ ] Faire passer `requesterUserId` de la préparation au `record()` (lire `settle-pending-email.ts` et `confirm-pending-email.ts` d'abord ; le demandeur y est déjà comparé). Test : après un « oui » d'invitation, la trace porte le demandeur.
- [ ] Commit `feat(recruitment): la trace d'un entretien envoyé retient le demandeur`.

### Tâche 4 — Le balayage du cron : relancer le lendemain

**Files:** créer `application/services/ask-interview-feedback.ts` ; test `ask-interview-feedback.test.ts`.

**Interfaces — Produces:**
```ts
export interface AskFeedbackDeps {
  sent: Pick<SentInterviewRepository, 'findAwaitingFeedback' | 'claimFeedbackAsk' | 'rollbackFeedbackAsk'>;
  feedback: Pick<InterviewFeedbackRepository, 'open'>;
  sendDirectMessage(userId: string, text: string): Promise<void>;
  now(): Date;
}
export interface AskFeedbackReport { readonly asked: number; readonly failed: number; readonly skipped: number }
export async function askInterviewFeedback(deps: AskFeedbackDeps): Promise<AskFeedbackReport>;
```

Règle « le lendemain » : on relance un entretien dont le JOUR LOCAL (fuseau de l'entreprise, via `readLocalParts` / la fonction de jour local déjà utilisée par `isDueForDispatch`) est antérieur au jour local d'aujourd'hui. Jamais en UTC.

Tests (rouges d'abord) : un entretien d'hier est relancé une fois (second appel → `asked: 0`) ; celui d'aujourd'hui non ; celui sans demandeur non ; échec d'envoi → `rollbackFeedbackAsk` appelé, `failed: 1`, la ligne `interview_feedback` n'est PAS laissée (ouvrir la ligne APRÈS l'envoi réussi, ou la supprimer au rollback — choisir « envoyer d'abord, ouvrir ensuite, rollback seulement si l'envoi échoue » ; si l'ouverture échoue après un envoi réussi, journaliser en `error` et NE PAS rollback, pour ne jamais écrire deux fois à quelqu'un).

- [ ] Rouge, implémentation (≤ 5 fonctions, ≤ 20 lignes chacune), vert. Commit.
- [ ] Brancher `sendDirectMessage` : lire comment `dispatch-due-reminders.ts` ouvre le message privé du destinataire (`rememberDmChannel` / `SlackAdapter.sendMessage`) et réutiliser la même résolution ; ne pas en inventer une seconde.

### Tâche 5 — Enregistrer la réponse (sans jamais avaler une autre demande)

**Files:** créer `application/services/capture-interview-feedback.ts`, `infrastructure/handlers/interview-feedback.ts` ; tests `capture-interview-feedback.test.ts` et un test de handler.

**Interfaces — Produces:**
```ts
export async function captureInterviewFeedback(deps: {
  feedback: Pick<InterviewFeedbackRepository, 'findAskedFor' | 'answer'>;
  now(): Date;
}, input: { userId: string; text: string; lastAssistantTurnIsAsk: boolean }): Promise<{ handled: boolean; reply?: string }>;
```
Règles : ne traite que si `lastAssistantTurnIsAsk` (le dernier tour de Marcel est la relance : même technique que `pendingInterviewStep`, qui cherche la question dans le dernier tour assistant) ET qu'une ligne `asked` existe pour ce demandeur ET que `readFeedbackReply` ne rend pas `unrelated`. Sinon `{ handled: false }` et le message part au traitement normal. `answer()` rend le compte : si 0, `handled: false` (déjà traité).

Place dans l'ordre de `handleMessage` : APRÈS détresse, effacement, mémorisation, profil terminé, « oui/non » d'un email en attente et question d'accueil ; AVANT le modèle. Un test vérifie que « oublie ce que je t'ai dit » après une relance efface et n'est PAS enregistré comme avis (la faute exacte du 2026-08-19 sur l'entretien d'accueil).

- [ ] Tests rouges : avis enregistré + accusé fixe ; « pas d'avis » → statut `declined` ; message hors relance ignoré ; effacement prioritaire ; second message après réponse non capturé.
- [ ] Implémenter, vert, commit.

### Tâche 6 — Relire : « avis sur <nom> » (court-circuit, zéro modèle)

**Files:** créer `application/services/lookup-interview-feedback.ts` ; test.

Reconnaissance par prédicat pur (`avis sur`, `avis de … sur`, formes tapées sans accent), motif écrit sans accent et texte plié avant test. Autorisation : l'auteur de l'avis ou le niveau `full` ; un autre demandeur voit seulement « Je n'ai aucun avis te concernant sur cette personne. » — même message que « aucun avis », pour ne pas devenir un oracle d'existence. La réponse rend, par avis, nom, poste, date d'entretien et texte, en mrkdwn, avec une première ligne fixe rappelant la date d'effacement. Plafond : 5 avis par réponse.

- [ ] Tests rouges : auteur lit ; manager lit ; tiers reçoit le refus neutre ; nom absent → texte fixe ; apostrophes typographiques ; l'avis rendu ne contient jamais l'adresse du candidat (elle n'est pas stockée : test sur la ligne).
- [ ] Implémenter, vert, commit.

### Tâche 7 — Miroir des court-circuits et câblage

**Files:** `handlers/interview-feedback.ts`, `slack-events.handler.ts` (un seul point d'appel, pas d'option propagée dans un fichier déjà trop gros), `rate-limit` miroir, `reminders-dispatch.route.ts`, `prune-candidate-records.ts`.

- [ ] La relecture « avis sur » dépend d'un TEXTE seulement : l'ajouter au miroir `isAnsweredWithoutModel` avec sa charge d'essai (le test d'exhaustivité du miroir fait rougir sans elle).
- [ ] La capture de réponse dépend d'un ÉTAT (dernier tour + ligne en base) : l'ajouter au second miroir `settlesWithoutModel` (après un refus, chemin rare), sinon la personne à son plafond quotidien ne peut pas répondre à la relance. Échoue VERS le refus sur panne de lecture.
- [ ] Cron : appeler `askInterviewFeedback` après `dispatchDueReminders`, sous `try`, une panne ne doit pas empêcher la remise des rappels ni la purge ; ajouter `feedback: { asked, failed, skipped }` à la réponse JSON.
- [ ] Purge : `pruneInterviewFeedback(repo, now)` = `pruneInterviewsBefore(now - FEEDBACK_RETENTION_MS)` ; l'inclure dans `pruneCandidateRecords` (rendre le compte dans `CandidateRecordsPruned`).
- [ ] `src/shared/agent-capabilities.ts` : aucun nouvel outil, donc rien à y déclarer ; vérifier que `read-tool-quarantine` et `agent-wiring-is-derived` restent verts.

### Tâche 8 — Documentation, mesures, et ce qui exige un accord

- [ ] Page `docs/conception/recruitment.md` : une section par nouveau fichier, ancrée sur les déclarations (`**Avant \`export function …\`**`), qui dit : pourquoi le demandeur seul, pourquoi pas de note chiffrée, pourquoi 183 jours, pourquoi aucune adresse dans la table, pourquoi la relecture n'est pas un outil, pourquoi « envoyer d'abord, ouvrir ensuite ».
- [ ] `npm run typecheck && npm run test:unit` ; `npx eslint src/features/recruitment src/api` à 0 avertissement ; `npm run structure` : « aggravés : 0 » (si un fichier existant dépasse, sortir le code dans un fichier neuf et réexporter, ne pas faire grossir) ; `npx tsx scripts/structure/report.mts --write` seulement si des « améliorés » sont à consigner.
- [ ] Ajouter à `REGLES.md` toute règle apprise.
- [ ] Commit(s) ; `CHANGELOG.md` (sur disque) décrit le lot comme « local, non déployé ».
- [ ] **STOP — accord explicite requis avant** : appliquer les DEUX DDL sur la Turso de production, pousser, redéployer, envoyer une sonde Slack. Ordre : DDL, push, déploiement, sonde. Sonde : insérer une ligne `sent_interview` d'hier avec le demandeur de test, lancer le balayage, vérifier le message privé, répondre « pas d'avis » (ne rien enregistrer de réel), supprimer les lignes de test, noter dans `CHANGELOG.md`.

## Auto-revue

- Couverture : relance le lendemain (T3-T4), réponse enregistrée (T5), retrouvable (T6), effacement à six mois (T2, T7), annulation sans relance (décision 4), aucune adresse externe stockée (contraintes).
- Risque principal : capturer une phrase quelconque comme avis. Garde : dernier tour = relance, ligne `asked` existante, priorité des court-circuits, refus possible, test dédié.
- Risque secondaire : jugement sur une personne extérieure lisible par trop de monde. Garde : auteur + manager seulement, refus neutre pour les autres, six mois, jamais envoyé au modèle ni par email.
- Point à vérifier hors code avant la production : le délai de six mois n'a pas de source juridique béninoise ou nigériane trouvée (déjà noté dans le plan général). À faire valider par un juriste ou l'autorité de protection des données.

## Écarts constatés à l'implémentation (2026-12-18)

- **Reconnaissance de la réponse** : le plan disait « le dernier tour de Marcel est la relance ». Impossible : la relance part du cron, hors conversation, et la mémoire du fil ne dure que 60 minutes. La réponse doit donc commencer par « avis : » (ou être exactement « pas d'avis »), et une ligne `asked` doit exister pour la personne. Le texte de la relance l'explique.
- **Prise** : pas de colonne `feedback_asked_at` sur `sent_interview`. La prise est l'insertion de la ligne `interview_feedback` (clé primaire = empreinte de adresse + date), rendue si l'envoi échoue. Une seule DDL de colonne reste : `requester_user_id`.
- **Archive** : un avis tapé en message privé aurait été copié dans `channel_messages` (jamais purgé par défaut). `archiveExclusion` l'écarte, sur le même principe que la détresse.
- **Mémoire de fil** : la réponse est postée avec `remember: false`, sinon l'avis aurait été rejoué au modèle.
- **Fichiers** : pour tenir le cliquet de structure, les nouveaux fichiers vivent dans des sous-dossiers (`feedback/`, `turn/`, `cron/`, `shared/interview/`).
