# Dates plus tolérantes pour l'agent de recrutement — plan d'implémentation

> **Pour les agents qui exécutent ce plan :** utiliser superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, tâche par tâche. Les étapes sont des cases à cocher (`- [ ]`).

**Objectif :** que « envoie un email d'entretien à X pour le 15 septembre à 14h » aboutisse directement à la question de confirmation, sans que l'agent demande l'année ni un format technique avec fuseau.

**Architecture :** le modèle transcrit une date et une heure **locales** (« 2026-09-15T14:00 », ou « 09-15T14:00 » si l'année n'a pas été dite). Le code ajoute le fuseau de l'entreprise (`RECRUITMENT_TIMEZONE`, par défaut `Africa/Lagos`) et, si l'année manque, choisit l'année courante ou la suivante. Le format ISO complet avec décalage reste accepté tel quel. Les trois bornes existantes (futur, moins d'un an, date lisible) et le réaffichage en toutes lettres avant le « oui » ne changent pas.

**Stack :** TypeScript strict, Zod 3.25.76, Vitest, `Intl.DateTimeFormat` (aucune dépendance nouvelle).

**Spécification :** `docs/superpowers/plans/2026-12-17-agent-recrutement-evolutions.md`, point 1, et l'entrée ouverte de `TODO.md` « recruitmentAgent réclame de l'ISO 8601 à un humain ».

## Contraintes globales

- Documentation en français, code et identifiants en anglais.
- Aucun commentaire explicatif dans `src/` : le pourquoi va dans `docs/conception/recruitment.md`, accroché sur une déclaration réelle, sous un titre `## \`chemin\`` qui correspond à un vrai fichier.
- Cliquet de structure (ADR-008) : 100 lignes et 5 fonctions par fichier, 20 lignes par fonction, 10 fichiers par dossier.
- `domain` reste du TypeScript pur, sans import de framework.
- Ne pas modifier un ADR.
- Le modèle ne rédige aucun texte sortant ; le réaffichage de la date en toutes lettres avant le « oui » ne doit jamais disparaître.
- Pas de `git add -A` : ajouter les fichiers par chemin explicite. Ne pas toucher aux fichiers non suivis du dépôt (prototypes, PDF, rapports).
- Fin de message de commit : `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Ni push, ni redéploiement, ni message Slack de test sans accord explicite de Karyl.

## Décision prise pour une date sans année

Si l'année manque : année courante si la date est encore dans le futur. Si elle est passée depuis **7 jours ou moins**, refus `date_in_past` (probable faute de frappe, par exemple « hier »). Si elle est passée depuis plus longtemps, année suivante. Si l'année est donnée et passée, refus comme aujourd'hui.

## Fichiers

| Fichier | Action | Rôle |
| --- | --- | --- |
| `src/features/recruitment/domain/value-objects/interview-local-time.ts` | créer | lit une date locale, la convertit en instant UTC selon un fuseau, choisit l'année |
| `src/features/recruitment/domain/value-objects/interview-schedule.ts` | modifier | accepte la forme locale en plus de l'ISO avec décalage |
| `src/features/recruitment/application/tools/schedule-candidate-interview.ts` | modifier | description du champ `startsAt` |
| `src/features/recruitment/application/agents/recruitment-agent.ts` | modifier (ligne 19) | l'instruction ne demande plus de « vérifier l'année » à la personne |
| `tests/unit/recruitment/interview-local-time.test.ts` | créer | tests du nouveau module |
| `tests/unit/recruitment/interview-schedule.test.ts` | créer | tests de `parseInterviewSchedule` |
| `tests/unit/recruitment/schedule-candidate-interview.test.ts` | modifier | un cas bout en bout |
| `docs/conception/recruitment.md` | modifier | le pourquoi |
| `TODO.md`, `CHANGELOG.md` | modifier | clore l'entrée, consigner le lot |

---

### Tâche 1 : lire une date locale et la convertir en instant

**Fichiers :**
- Créer : `src/features/recruitment/domain/value-objects/interview-local-time.ts`
- Tester : `tests/unit/recruitment/interview-local-time.test.ts`

**Interfaces :**
- Produit : `readLocalParts(text: string): LocalParts | null`, `zonedToUtc(parts: ResolvedParts, timeZone: string): Date | null`, `resolveLocalStart(text: string, now: Date, timeZone: string): LocalStartResult`.
- Types : `LocalStartResult = { ok: true; at: Date } | { ok: false; reason: 'invalid_date' | 'date_in_past' }`.

- [ ] **Étape 1 : écrire le test qui échoue**

Créer `tests/unit/recruitment/interview-local-time.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import {
  readLocalParts,
  resolveLocalStart,
  zonedToUtc,
} from '../../../src/features/recruitment/domain/value-objects/interview-local-time';

const NOW = new Date('2026-08-14T10:00:00.000Z');
const LAGOS = 'Africa/Lagos';

describe('readLocalParts', () => {
  it('lit une date locale complète', () => {
    expect(readLocalParts('2026-09-15T14:00')).toEqual({
      year: 2026,
      month: 9,
      day: 15,
      hour: 14,
      minute: 0,
    });
  });

  it('accepte les secondes et un espace à la place du T', () => {
    expect(readLocalParts('2026-09-15 14:30:00')?.minute).toBe(30);
  });

  it('lit une date sans année', () => {
    expect(readLocalParts('09-15T14:00')).toEqual({
      year: null,
      month: 9,
      day: 15,
      hour: 14,
      minute: 0,
    });
  });

  it('rend null sur tout ce qui n’est pas une date locale', () => {
    expect(readLocalParts('le 15 septembre')).toBeNull();
    expect(readLocalParts('2026-09-15')).toBeNull();
    expect(readLocalParts('')).toBeNull();
  });
});

describe('zonedToUtc', () => {
  it('convertit selon le fuseau, UTC+1 toute l’année à Lagos', () => {
    const at = zonedToUtc({ year: 2026, month: 9, day: 15, hour: 14, minute: 0 }, LAGOS);
    expect(at?.toISOString()).toBe('2026-09-15T13:00:00.000Z');
  });

  it('suit l’heure d’été et l’heure d’hiver', () => {
    const summer = zonedToUtc(
      { year: 2026, month: 9, day: 15, hour: 14, minute: 0 },
      'Europe/Paris',
    );
    const winter = zonedToUtc(
      { year: 2026, month: 12, day: 15, hour: 14, minute: 0 },
      'Europe/Paris',
    );
    expect(summer?.toISOString()).toBe('2026-09-15T12:00:00.000Z');
    expect(winter?.toISOString()).toBe('2026-12-15T13:00:00.000Z');
  });

  it('rend null pour un jour qui n’existe pas', () => {
    expect(zonedToUtc({ year: 2026, month: 2, day: 30, hour: 9, minute: 0 }, LAGOS)).toBeNull();
    expect(zonedToUtc({ year: 2026, month: 9, day: 15, hour: 25, minute: 0 }, LAGOS)).toBeNull();
  });

  it('rend null pour un fuseau inconnu au lieu de lever', () => {
    expect(
      zonedToUtc({ year: 2026, month: 9, day: 15, hour: 9, minute: 0 }, 'Mars/Olympus'),
    ).toBeNull();
  });
});

describe('resolveLocalStart', () => {
  it('prend l’année courante quand la date est encore à venir', () => {
    const out = resolveLocalStart('09-15T14:00', NOW, LAGOS);
    expect(out).toEqual({ ok: true, at: new Date('2026-09-15T13:00:00.000Z') });
  });

  it('refuse une date sans année passée depuis moins de 7 jours', () => {
    expect(resolveLocalStart('08-11T14:00', NOW, LAGOS)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
  });

  it('passe à l’année suivante quand la date est passée depuis longtemps', () => {
    const out = resolveLocalStart('03-02T09:00', NOW, LAGOS);
    expect(out).toEqual({ ok: true, at: new Date('2027-03-02T08:00:00.000Z') });
  });

  it('laisse l’année donnée telle quelle, les bornes sont ailleurs', () => {
    const out = resolveLocalStart('2025-03-02T09:00', NOW, LAGOS);
    expect(out).toEqual({ ok: true, at: new Date('2025-03-02T08:00:00.000Z') });
  });

  it('rend invalid_date sur du texte libre', () => {
    expect(resolveLocalStart('jeudi prochain', NOW, LAGOS)).toEqual({
      ok: false,
      reason: 'invalid_date',
    });
  });
});
```

- [ ] **Étape 2 : lancer le test, constater l'échec**

Commande : `npx vitest run tests/unit/recruitment/interview-local-time.test.ts`
Attendu : échec, module introuvable.

- [ ] **Étape 3 : écrire l'implémentation minimale**

Créer `src/features/recruitment/domain/value-objects/interview-local-time.ts` :

```ts
export interface LocalParts {
  readonly year: number | null;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

export type ResolvedParts = Omit<LocalParts, 'year'> & { readonly year: number };

export type LocalStartResult =
  | { readonly ok: true; readonly at: Date }
  | { readonly ok: false; readonly reason: 'invalid_date' | 'date_in_past' };

const LOCAL_FORM = /^(?:(\d{4})-)?(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;
const RECENT_PAST_MS = 7 * 24 * 60 * 60 * 1000;
const INVALID: LocalStartResult = { ok: false, reason: 'invalid_date' };

export function readLocalParts(text: string): LocalParts | null {
  const match = LOCAL_FORM.exec(text.trim());
  if (!match) {
    return null;
  }
  return {
    year: match[1] ? Number(match[1]) : null,
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  };
}

function isCalendarDate(p: ResolvedParts): boolean {
  const probe = new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
  return (
    probe.getUTCFullYear() === p.year &&
    probe.getUTCMonth() === p.month - 1 &&
    probe.getUTCDate() === p.day &&
    p.hour < 24 &&
    p.minute < 60
  );
}

function offsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

export function zonedToUtc(p: ResolvedParts, timeZone: string): Date | null {
  if (!isCalendarDate(p)) {
    return null;
  }
  try {
    const naive = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const first = naive - offsetMs(new Date(naive), timeZone);
    return new Date(naive - offsetMs(new Date(first), timeZone));
  } catch {
    return null;
  }
}

export function resolveLocalStart(text: string, now: Date, timeZone: string): LocalStartResult {
  const parts = readLocalParts(text);
  if (!parts) {
    return INVALID;
  }
  if (parts.year !== null) {
    const at = zonedToUtc({ ...parts, year: parts.year }, timeZone);
    return at ? { ok: true, at } : INVALID;
  }
  const thisYear = Number(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(now));
  const first = zonedToUtc({ ...parts, year: thisYear }, timeZone);
  if (!first) {
    return INVALID;
  }
  if (first.getTime() > now.getTime()) {
    return { ok: true, at: first };
  }
  if (now.getTime() - first.getTime() <= RECENT_PAST_MS) {
    return { ok: false, reason: 'date_in_past' };
  }
  const next = zonedToUtc({ ...parts, year: thisYear + 1 }, timeZone);
  return next ? { ok: true, at: next } : INVALID;
}
```

Le fichier compte 5 fonctions exportées ou non (`readLocalParts`, `isCalendarDate`, `offsetMs`, `zonedToUtc`, `resolveLocalStart`) : c'est la limite. Ne pas en ajouter une sixième ici.

- [ ] **Étape 4 : relancer le test, constater le succès**

Commande : `npx vitest run tests/unit/recruitment/interview-local-time.test.ts`
Attendu : tous les cas passent. Si `Intl` rend une heure « 24 » à minuit sur la machine, c'est `hourCycle: 'h23'` qui la corrige ; ne pas contourner autrement.

- [ ] **Étape 5 : vérifier le cliquet de structure**

Commande : `npm run structure`
Attendu : aucune violation nouvelle (fichier ≤ 100 lignes, fonctions ≤ 20 lignes). En cas de dépassement, extraire plutôt que d'effacer des lignes.

- [ ] **Étape 6 : commit**

```bash
git add src/features/recruitment/domain/value-objects/interview-local-time.ts tests/unit/recruitment/interview-local-time.test.ts
git commit -m "feat(recruitment): lecture d'une date locale et conversion selon le fuseau" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Tâche 2 : brancher la forme locale dans `parseInterviewSchedule`

**Fichiers :**
- Modifier : `src/features/recruitment/domain/value-objects/interview-schedule.ts`
- Tester : `tests/unit/recruitment/interview-schedule.test.ts` (nouveau)

**Interfaces :**
- Consomme : `resolveLocalStart(text, now, timeZone)` de la tâche 1.
- Produit : `parseInterviewSchedule(text, now)` inchangé en signature ; accepte en plus « 2026-09-15T14:00 » et « 09-15T14:00 ».

- [ ] **Étape 1 : écrire le test qui échoue**

Créer `tests/unit/recruitment/interview-schedule.test.ts` :

```ts
import { describe, it, expect } from 'vitest';

import { parseInterviewSchedule } from '../../../src/features/recruitment/domain/value-objects/interview-schedule';

const NOW = new Date('2026-08-14T10:00:00.000Z');

describe('parseInterviewSchedule — dates tolérantes', () => {
  it('garde le format ISO avec décalage tel quel', () => {
    const out = parseInterviewSchedule('2026-08-20T14:00:00+01:00', NOW);
    expect(out.ok && out.schedule.at.toISOString()).toBe('2026-08-20T13:00:00.000Z');
  });

  it('garde le format ISO en UTC, celui que la préparation enregistrée rejoue', () => {
    const out = parseInterviewSchedule('2026-08-20T13:00:00.000Z', NOW);
    expect(out.ok && out.schedule.at.toISOString()).toBe('2026-08-20T13:00:00.000Z');
  });

  it('accepte une date locale sans fuseau et applique celui de l’entreprise', () => {
    const out = parseInterviewSchedule('2026-09-15T14:00', NOW);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.schedule.at.toISOString()).toBe('2026-09-15T13:00:00.000Z');
      expect(out.schedule.humanReadable).toContain('15 septembre 2026');
      expect(out.schedule.humanReadable).toContain('14:00');
      expect(out.schedule.humanReadable).toContain('UTC+01:00');
    }
  });

  it('accepte une date sans année', () => {
    const out = parseInterviewSchedule('09-15T14:00', NOW);
    expect(out.ok && out.schedule.at.toISOString()).toBe('2026-09-15T13:00:00.000Z');
  });

  it('refuse toujours le passé, avec ou sans année', () => {
    expect(parseInterviewSchedule('2026-08-01T10:00', NOW)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
    expect(parseInterviewSchedule('08-12T10:00', NOW)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
  });

  it('refuse toujours au-delà d’un an', () => {
    expect(parseInterviewSchedule('2028-01-01T10:00', NOW)).toEqual({
      ok: false,
      reason: 'date_too_far',
    });
  });

  it('refuse le texte libre et les jours inexistants', () => {
    expect(parseInterviewSchedule('jeudi prochain', NOW)).toEqual({
      ok: false,
      reason: 'invalid_date',
    });
    expect(parseInterviewSchedule('2026-02-30T10:00', NOW)).toEqual({
      ok: false,
      reason: 'invalid_date',
    });
  });
});
```

- [ ] **Étape 2 : lancer le test, constater l'échec**

Commande : `npx vitest run tests/unit/recruitment/interview-schedule.test.ts`
Attendu : les cas « date locale » et « sans année » échouent. Les cas ISO passent déjà.

- [ ] **Étape 3 : implémenter**

Dans `src/features/recruitment/domain/value-objects/interview-schedule.ts`, ajouter l'import et la fonction, puis remplacer le début de `parseInterviewSchedule`. Fichier complet après modification :

```ts
import {
  DISPLAY_TIMEZONE,
  frenchFullLabel,
  frenchShortLabel,
} from '../../../../shared/french-datetime';
import { resolveLocalStart } from './interview-local-time';

export const INTERVIEW_TIMEZONE = DISPLAY_TIMEZONE;

export const MAX_INTERVIEW_HORIZON_MS = 365 * 24 * 60 * 60 * 1000;

const OFFSET_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export type InterviewScheduleError = 'invalid_date' | 'date_in_past' | 'date_too_far';

export interface InterviewSchedule {
  readonly at: Date;
  readonly humanReadable: string;
  readonly shortLabel: string;
}

function resolveStart(
  text: string,
  now: Date,
): { ok: true; at: Date } | { ok: false; reason: InterviewScheduleError } {
  const trimmed = text.trim();
  if (OFFSET_SUFFIX.test(trimmed)) {
    const at = new Date(trimmed);
    return Number.isNaN(at.getTime()) ? { ok: false, reason: 'invalid_date' } : { ok: true, at };
  }
  return resolveLocalStart(trimmed, now, INTERVIEW_TIMEZONE);
}

export function parseInterviewSchedule(
  isoDateTime: string,
  now: Date,
): { ok: true; schedule: InterviewSchedule } | { ok: false; reason: InterviewScheduleError } {
  const start = resolveStart(isoDateTime, now);
  if (!start.ok) {
    return start;
  }
  const at = start.at;

  if (at.getTime() <= now.getTime()) {
    return { ok: false, reason: 'date_in_past' };
  }

  if (at.getTime() - now.getTime() > MAX_INTERVIEW_HORIZON_MS) {
    return { ok: false, reason: 'date_too_far' };
  }

  return {
    ok: true,
    schedule: {
      at,
      humanReadable: frenchFullLabel(at, INTERVIEW_TIMEZONE),
      shortLabel: frenchShortLabel(at, INTERVIEW_TIMEZONE),
    },
  };
}
```

- [ ] **Étape 4 : tests du module et des voisins**

Commande : `npx vitest run tests/unit/recruitment tests/unit/handlers/pending-email-confirmation.test.ts`
Attendu : tout passe, y compris les tests existants de l'entretien (la préparation enregistrée est relue en UTC avec `Z`, donc sur le chemin inchangé).

- [ ] **Étape 5 : commit**

```bash
git add src/features/recruitment/domain/value-objects/interview-schedule.ts tests/unit/recruitment/interview-schedule.test.ts
git commit -m "feat(recruitment): parseInterviewSchedule accepte une date locale, avec ou sans année" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Tâche 3 : dire au modèle de ne plus demander l'année ni le fuseau

**Fichiers :**
- Modifier : `src/features/recruitment/application/tools/schedule-candidate-interview.ts` (champ `startsAt`)
- Modifier : `src/features/recruitment/application/agents/recruitment-agent.ts` (ligne 19)
- Tester : `tests/unit/recruitment/schedule-candidate-interview.test.ts`

**Interfaces :**
- Consomme : `parseInterviewSchedule` de la tâche 2.

- [ ] **Étape 1 : écrire le test qui échoue**

Ajouter dans `tests/unit/recruitment/schedule-candidate-interview.test.ts`, dans le `describe` principal, après le test « REFUSE une date passée sans rien poster » :

```ts
  it('prépare une date locale sans fuseau ni année, sans aucune question intermédiaire', async () => {
    const { tool, sendText } = toolWith();

    const out = (await tool.execute!(
      { ...INPUT, startsAt: '08-20T14:00' } as never,
      slackCtx() as never,
    )) as { status: string; whenLabel: string };

    expect(out.status).toBe('awaiting_confirmation');
    expect(out.whenLabel).toContain('20 août 2026');
    expect(out.whenLabel).toContain('14:00');
    expect(out.whenLabel).toContain('UTC+01:00');
    expect(sendText).toHaveBeenCalledTimes(1);
  });
```

- [ ] **Étape 2 : lancer le test**

Commande : `npx vitest run tests/unit/recruitment/schedule-candidate-interview.test.ts`
Attendu : ce test passe déjà grâce à la tâche 2. C'est voulu : il verrouille le comportement de bout en bout. Si Zod le refuse, c'est que le schéma a changé depuis la rédaction de ce plan : le relire.

- [ ] **Étape 3 : changer la description du champ**

Dans `schedule-candidate-interview.ts`, remplacer la description de `startsAt` :

```ts
  startsAt: z
    .string()
    .describe(
      'Date et heure LOCALES de l’entretien, ex. 2026-09-15T14:00 (09-15T14:00 si l’année n’a pas été dite). Sans fuseau. Ne demande JAMAIS l’année ni le fuseau. Transcris ce qui a été dit, n’invente ni jour ni heure.',
    ),
```

Dans `recruitment-agent.ts`, ligne 19, remplacer
`Transcris la date telle qu'elle a été dite, n'en invente aucune, et vérifie l'année.`
par
`Transcris la date telle qu'elle a été dite, n'en invente aucune. Ne demande jamais l'année ni le fuseau.`

- [ ] **Étape 4 : budget de tokens et suite complète**

Le schéma de l'outil est renvoyé au modèle à chaque aller-retour : mesurer.
Commande : `npx vitest run tests/unit/agents/agent-instructions-budget.test.ts tests/unit/tools/tool-result-budget.test.ts`
Attendu : verts. Si le plafond de l'agent de recrutement est dépassé, raccourcir la description (supprimer l'exemple sans année) plutôt que relever le plafond.

Puis : `npm run typecheck && npm run test:unit`
Attendu : typecheck propre. Pour les tests, la suite était à 3 598 sur 3 599 avant ce lot, le seul échec étant `tests/unit/notification/reminder-dispatch.test.ts` (délai de 5 s, antérieur à ce lot). Tout autre échec est à traiter.

- [ ] **Étape 5 : commit**

```bash
git add src/features/recruitment/application/tools/schedule-candidate-interview.ts src/features/recruitment/application/agents/recruitment-agent.ts tests/unit/recruitment/schedule-candidate-interview.test.ts
git commit -m "feat(recruitment): le modèle ne demande plus l'année ni le fuseau" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Tâche 4 : documenter le pourquoi et clore l'entrée ouverte

**Fichiers :**
- Modifier : `docs/conception/recruitment.md`
- Modifier : `TODO.md` (entrée « recruitmentAgent réclame de l'ISO 8601 à un humain »)
- Modifier : `CHANGELOG.md`

- [ ] **Étape 1 : nouvelle section dans `docs/conception/recruitment.md`**

Insérer **avant** le titre `## \`features/recruitment/domain/value-objects/interview-schedule.ts\``, dans l'ordre alphabétique des fichiers :

```markdown
## `features/recruitment/domain/value-objects/interview-local-time.ts`

**Avant `export function readLocalParts(text: string): LocalParts | null {`**

Une date d'entretien se dit « le 15 septembre à 14h » : sans fuseau, souvent sans année. Le
modèle transcrit seulement ce qui a été dit, et c'est le CODE qui complète ce qui a une valeur
par défaut évidente : le fuseau de l'entreprise, et l'année. Avant ce module, le modèle
réclamait à la personne « l'année et le fuseau (format ISO 8601) » : un langage de système, et
un aller-retour de plus, poste de coût dominant du dépôt.

⚠️ Ne LÈVE jamais : un texte illisible rend `null`, et le verdict `invalid_date` arrive
jusqu'à la personne.

**Avant `export function zonedToUtc(p: ResolvedParts, timeZone: string): Date | null {`**

La conversion passe deux fois par le décalage du fuseau : le décalage dépend de l'instant que
l'on cherche, donc un premier calcul donne une approximation et le second la corrige autour
d'un changement d'heure. Un fuseau inconnu rend `null`, il ne lève pas.

**Avant `export function resolveLocalStart(text: string, now: Date, timeZone: string): LocalStartResult {`**

Année absente : l'année courante si la date est à venir ; REFUS si elle est passée depuis
sept jours ou moins (« hier » dit par erreur) ; année suivante au-delà. Le refus des dates
proches du passé est délibéré : choisir l'année suivante pour un jour tombé hier enverrait une
invitation à onze mois de là, que le réaffichage en toutes lettres ferait voir, mais une
erreur évitée avant le « oui » vaut mieux qu'une erreur vue au « oui ».
Année donnée et passée : acceptée ici, la borne « futur » de `parseInterviewSchedule` la refuse.
```

Dans la section existante `interview-schedule.ts`, sous l'entrée « Avant `export function parseInterviewSchedule(` », ajouter un paragraphe :

```markdown
Deux formes d'entrée : un ISO avec décalage (`Z` ou `+01:00`), pris tel quel — c'est la forme
sous laquelle la préparation enregistrée est rejouée au « oui » —, et une date LOCALE sans
décalage, interprétée dans `INTERVIEW_TIMEZONE`. Le réaffichage en toutes lettres reste la
seule protection contre une mauvaise supposition de fuseau ou d'année : ne jamais le retirer.
```

- [ ] **Étape 2 : vérifier les tests d'ancrage de la documentation**

Commande : `npx vitest run tests/unit/quality`
Attendu : verts. Si un test réclame une ancre introuvable, corriger le texte de l'ancre pour qu'il recopie exactement la ligne de déclaration du fichier source.

- [ ] **Étape 3 : TODO et CHANGELOG**

Dans `TODO.md`, passer l'entrée « `recruitmentAgent` réclame de l'ISO 8601 à un humain » de `- [ ]` à `- [x]` et ajouter en fin d'entrée : « Fermé le 2026-12-17 : date locale sans fuseau acceptée, année déduite (voir `docs/conception/recruitment.md`). » Dans `CHANGELOG.md`, ajouter un lot daté du 2026-12-17 décrivant le changement en trois lignes.

- [ ] **Étape 4 : commit**

```bash
git add docs/conception/recruitment.md TODO.md CHANGELOG.md
git commit -m "docs(recruitment): pourquoi la date locale, clôture de l'entrée ISO 8601" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Tâche 5 : vérification réelle (uniquement sur accord de Karyl)

Rien de cette tâche ne s'exécute sans accord explicite, car elle publie du code et consomme du quota de modèle.

- [ ] **Étape 1 : demander l'accord pour trois gestes séparés** : envoyer les commits locaux en ligne, redéployer sur Dokploy, jouer une phrase de test dans Slack.
- [ ] **Étape 2 : phrase de test.** Dans le message privé du manager : « Envoie un email d'entretien à karylsoumaila1@gmail.com pour le 15 janvier à 14h ». Attendu : la question de confirmation s'affiche directement, avec la date en toutes lettres et « UTC+01:00 », sans demande d'année ni de format. **Ne jamais répondre « oui »** : ce serait un vrai envoi.
- [ ] **Étape 3 : cas refusés.** Rejouer « pour hier à 10h » : attendu, un refus lisible, sans question de confirmation. Chaque phrase consomme du quota (environ 19 messages par jour au total, 5 par minute).
- [ ] **Étape 4 : consigner le résultat** dans le journal du lot, y compris un échec.

---

## Auto-relecture

- **Couverture de la spécification :** « le 15 septembre à 14h » (tâches 1 à 3), « jeudi prochain 9h » et « demain 10h30 » (le modèle connaît la date du jour par le préambule et écrit la date complète ; tâche 3 lui interdit de demander), date passée et plus d'un an toujours refusées (tâche 2), réaffichage conservé (aucune tâche ne le touche).
- **Limite assumée :** « jeudi prochain » et « demain » restent traduits par le modèle, pas par le code. C'est le seul calcul de date qui reste de son côté ; l'erreur éventuelle se voit dans la date réaffichée avant le « oui ». Le déplacer dans le code (accepter « demain » comme valeur) serait un changement de schéma plus lourd, non retenu ici.
- **Cohérence des noms :** `readLocalParts`, `zonedToUtc`, `resolveLocalStart`, `LocalParts`, `ResolvedParts`, `LocalStartResult` sont identiques dans toutes les tâches.
- **Pas de point vide :** chaque étape de code montre le code ; les commandes de vérification sont données avec le résultat attendu.
