import type { LocalParts } from './interview-local-time';

const WITH_YEAR = /^(\d\d\d\d)-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/;
const WITHOUT_YEAR = /^(\d\d)-(\d\d)[T ](\d\d):(\d\d)/;
const SECONDS = /^:\d\d$/;
const SECONDS_FRACTION = /^:\d\d\.\d{1,9}$/;

function hasValidTail(tail: string): boolean {
  return tail === '' || SECONDS.test(tail) || SECONDS_FRACTION.test(tail);
}

function toParts(year: number | null, rest: readonly string[]): LocalParts {
  const [month, day, hour, minute] = rest.map(Number);
  return { year, month, day, hour, minute };
}

export function readLocalParts(text: string): LocalParts | null {
  const trimmed = text.trim();
  const full = WITH_YEAR.exec(trimmed);
  const short = full ? null : WITHOUT_YEAR.exec(trimmed);
  const match = full ?? short;
  if (!match || !hasValidTail(trimmed.slice(match[0].length))) {
    return null;
  }
  return full ? toParts(Number(full[1]), full.slice(2)) : toParts(null, match.slice(1));
}
