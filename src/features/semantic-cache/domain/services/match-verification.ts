import { normalizeQuestion } from './question-normalizer';

const NEGATIONS = new Set(
  'pas jamais sans aucun aucune non rien nul nulle ni interdit impossible sauf'.split(' '),
);

function numbersOf(text: string): string {
  return (text.match(/\d+/gu) ?? []).sort().join(',');
}

function properNounsOf(text: string): string {
  const words = text.split(/\s+/u).slice(1);
  return words
    .filter((word) => /^\p{Lu}/u.test(word))
    .map((word) => normalizeQuestion(word))
    .sort()
    .join(',');
}

function negationsOf(text: string): string {
  return normalizeQuestion(text)
    .split(' ')
    .filter((word) => NEGATIONS.has(word))
    .sort()
    .join(',');
}

export function sameFacts(asked: string, cached: string): boolean {
  return (
    numbersOf(asked) === numbersOf(cached) &&
    properNounsOf(asked) === properNounsOf(cached) &&
    negationsOf(asked) === negationsOf(cached)
  );
}
