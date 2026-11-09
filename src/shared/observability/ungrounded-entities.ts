const MONTHS: readonly string[] = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
];

const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+/gu;
const ISO_DATE = /(?<![\p{L}\p{N}])\d{4}-\d{2}-\d{2}(?![\p{L}\p{N}])/gu;
// eslint-disable-next-line security/detect-non-literal-regexp
const FRENCH_DATE = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d{1,2})(?:er)?\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?(?![\\p{L}])`,
  'gu',
);
const CHANNEL = /<#(c[a-z0-9]+)(?=[|>])[^>]*>/gu;
const NUMBER = /(?<![\p{L}\p{N}])\d{2,}(?![\p{L}\p{N}])/gu;

interface Entity {
  readonly forms: readonly string[];
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function trimTrailingDots(text: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === '.') {
    end -= 1;
  }
  return text.slice(0, end);
}

function take(text: string, pattern: RegExp, toEntity: (m: RegExpMatchArray) => Entity) {
  const entities = [...text.matchAll(pattern)].map(toEntity);
  return { entities, rest: text.replace(pattern, ' ') };
}

function frenchDateEntity(m: RegExpMatchArray): Entity {
  const day = (m[1] ?? '').padStart(2, '0');
  const month = String(MONTHS.indexOf(m[2] ?? '') + 1).padStart(2, '0');
  return { forms: [m[0].trim(), `-${month}-${day}`] };
}

function extract(answer: string): Entity[] {
  let rest = fold(answer);
  const found: Entity[] = [];
  const steps: [RegExp, (m: RegExpMatchArray) => Entity][] = [
    [EMAIL, (m) => ({ forms: [trimTrailingDots(m[0])] })],
    [CHANNEL, (m) => ({ forms: [m[1] ?? ''] })],
    [ISO_DATE, (m) => ({ forms: [m[0]] })],
    [FRENCH_DATE, frenchDateEntity],
    [NUMBER, (m) => ({ forms: [m[0]] })],
  ];
  for (const [pattern, toEntity] of steps) {
    const step = take(rest, pattern, toEntity);
    found.push(...step.entities);
    rest = step.rest;
  }
  return found;
}

export function countUngroundedEntities(
  answer: string,
  toolResultsText: string | null,
): { checked: number; missing: number } {
  if (!toolResultsText) {
    return { checked: 0, missing: 0 };
  }
  const evidence = fold(toolResultsText);
  const entities = extract(answer);
  const missing = entities.filter((e) => !e.forms.some((form) => evidence.includes(form))).length;
  return { checked: entities.length, missing };
}
