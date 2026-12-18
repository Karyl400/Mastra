import { readLocalParts, zonedToUtc, type LocalParts } from './interview-local-time';

export type LocalStartResult =
  | { readonly ok: true; readonly at: Date }
  | { readonly ok: false; readonly reason: 'invalid_date' | 'date_in_past' };

const RECENT_PAST_MS = 7 * 24 * 60 * 60 * 1000;
const INVALID: LocalStartResult = { ok: false, reason: 'invalid_date' };

function chooseYear(parts: LocalParts, now: Date, timeZone: string): LocalStartResult {
  const thisYear = Number(
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(now),
  );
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

export function resolveLocalStart(text: string, now: Date, timeZone: string): LocalStartResult {
  const parts = readLocalParts(text);
  if (!parts) {
    return INVALID;
  }
  if (parts.year === null) {
    return chooseYear(parts, now, timeZone);
  }
  const at = zonedToUtc({ ...parts, year: parts.year }, timeZone);
  return at ? { ok: true, at } : INVALID;
}
