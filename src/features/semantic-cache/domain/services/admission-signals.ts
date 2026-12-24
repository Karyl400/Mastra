import { normalizeQuestion } from './question-normalizer';

const DATE_PATTERNS: readonly RegExp[] = [
  /\d{1,2}[/.-]\d{1,2}/u,
  /(?<!\d)(?:19|20)\d{2}(?!\d)/u,
  /\d{1,2}(?:er)?\s+(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout)/u,
  /\d{1,2}(?:er)?\s+(?:septembre|octobre|novembre|decembre)/u,
];
const TIME_WORDS = new Set(
  'aujourd hui demain hier ce soir matin cette semaine mois prochain prochaine dernier derniere maintenant actuellement lundi mardi mercredi jeudi vendredi samedi dimanche janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(
    ' ',
  ),
);

export function foldAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function hasDate(text: string): boolean {
  return DATE_PATTERNS.some((pattern) => pattern.test(text));
}

export function hasTimeWord(normalized: string): boolean {
  return normalized.split(' ').some((word) => TIME_WORDS.has(word));
}

export function namesRequester(normalized: string, names: readonly string[]): boolean {
  const words = new Set(normalized.split(' '));
  return names
    .flatMap((name) => normalizeQuestion(name).split(' '))
    .some((part) => part.length >= 3 && words.has(part));
}
