export const UNVERIFIED_EMAIL_PLACEHOLDER = '[adresse retirée : introuvable dans les données]';

export const UNAVAILABLE_VALUE = 'non disponible';

export interface EmailFactCheck {
  readonly text: string;
  readonly unsupported: readonly string[];
  readonly malformed: number;
}

const LOCAL_CHARS = /[\w.+-]/;
const DOMAIN_CHARS = /[\w.-]/;

const EMAIL_LABELS = ['adresse e-mail', 'adresse email', 'e-mail', 'email', 'courriel', 'mail'];

const DECLARED_ABSENCE = [
  'non renseigné',
  'non renseignée',
  'non disponible',
  'inconnu',
  'inconnue',
  'aucun',
  'aucune',
  'n/a',
  '—',
  '-',
];

interface Found {
  readonly start: number;
  readonly end: number;
  readonly address: string;
}

function findPlainEmails(text: string): Found[] {
  const found: Found[] = [];
  let at = text.indexOf('@');
  while (at !== -1) {
    let start = at;
    while (start > 0 && LOCAL_CHARS.test(text[start - 1]!)) {
      start -= 1;
    }
    let end = at + 1;
    while (end < text.length && DOMAIN_CHARS.test(text[end]!)) {
      end += 1;
    }
    while (end > at + 1 && text[end - 1] === '.') {
      end -= 1;
    }
    const domain = text.slice(at + 1, end);
    if (start < at && domain.includes('.') && !domain.startsWith('.')) {
      found.push({ start, end, address: text.slice(start, end).toLowerCase() });
    }
    at = text.indexOf('@', Math.max(end, at + 1));
  }
  return found;
}

function replaceUnsupportedLinks(
  text: string,
  supported: (address: string) => boolean,
  unsupported: Set<string>,
): string {
  let out = '';
  let cursor = 0;
  let open = text.indexOf('<mailto:');
  while (open !== -1) {
    const close = text.indexOf('>', open);
    if (close === -1) {
      break;
    }
    const inner = text.slice(open + '<mailto:'.length, close);
    const address = (inner.split('|')[0] ?? '').trim().toLowerCase();
    out += text.slice(cursor, open);
    if (supported(address)) {
      out += text.slice(open, close + 1);
    } else {
      unsupported.add(address);
      out += UNVERIFIED_EMAIL_PLACEHOLDER;
    }
    cursor = close + 1;
    open = text.indexOf('<mailto:', cursor);
  }
  return out + text.slice(cursor);
}

function replaceUnsupportedPlain(
  text: string,
  supported: (address: string) => boolean,
  unsupported: Set<string>,
): string {
  let out = '';
  let cursor = 0;
  for (const email of findPlainEmails(text)) {
    if (supported(email.address)) {
      continue;
    }
    unsupported.add(email.address);
    out += text.slice(cursor, email.start) + UNVERIFIED_EMAIL_PLACEHOLDER;
    cursor = email.end;
  }
  return out + text.slice(cursor);
}

function skipDecoration(line: string, from: number, chars: string): number {
  let i = from;
  while (i < line.length && chars.includes(line[i]!)) {
    i += 1;
  }
  return i;
}

function labelledValueStart(line: string): number | null {
  const start = skipDecoration(line, 0, ' \t*_•-');
  const rest = line.slice(start).toLowerCase();
  const label = EMAIL_LABELS.find((l) => rest.startsWith(l));
  if (!label) {
    return null;
  }
  const colon = skipDecoration(line, start + label.length, ' \t*_');
  if (line[colon] !== ':') {
    return null;
  }
  return skipDecoration(line, colon + 1, ' \t*_');
}

function repairMalformedLine(line: string): { line: string; malformed: boolean } {
  const valueStart = labelledValueStart(line);
  if (valueStart === null) {
    return { line, malformed: false };
  }
  const value = line.slice(valueStart).trim();
  const lowered = value.toLowerCase();
  if (
    value === '' ||
    value.includes('@') ||
    value.includes(UNVERIFIED_EMAIL_PLACEHOLDER) ||
    DECLARED_ABSENCE.some((absence) => lowered.startsWith(absence))
  ) {
    return { line, malformed: false };
  }
  return { line: line.slice(0, valueStart) + UNAVAILABLE_VALUE, malformed: true };
}

export function factCheckEmails(answer: string, evidence: string | null): EmailFactCheck {
  const unsupported = new Set<string>();
  let text = answer;

  if (evidence !== null) {
    const known = evidence.toLowerCase();
    const supported = (address: string) => address !== '' && known.includes(address);
    text = replaceUnsupportedLinks(text, supported, unsupported);
    text = replaceUnsupportedPlain(text, supported, unsupported);
  }

  let malformed = 0;
  text = text
    .split('\n')
    .map((line) => {
      const repaired = repairMalformedLine(line);
      if (repaired.malformed) {
        malformed += 1;
      }
      return repaired.line;
    })
    .join('\n');

  return { text, unsupported: [...unsupported], malformed };
}
