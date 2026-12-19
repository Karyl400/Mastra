export interface UpcomingRequest {
  readonly days: number;
}

const WEEK_DAYS = 7;
const DEFAULT_DAYS = 60;
const LEADERS = /^(?:donne(?:-moi)?|montre(?:-moi)?|affiche(?:-moi)?|quels sont|liste(?:-moi)?) /;
const SUBJECT =
  /^(?:mes|les) (?:prochains )?entretiens(?: (a venir|prevus|planifies|cette semaine))?$/;

function fold(text: string): string {
  const flat = text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
  let end = flat.length;
  while (end > 0 && '?.! '.includes(flat[end - 1] ?? '')) {
    end -= 1;
  }
  return flat.slice(0, end);
}

export function parseUpcomingRequest(text: string): UpcomingRequest | null {
  const match = SUBJECT.exec(fold(text).replace(LEADERS, ''));
  if (!match) {
    return null;
  }
  return { days: match[1] === 'cette semaine' ? WEEK_DAYS : DEFAULT_DAYS };
}
