import { normalizeQuestion } from './question-normalizer';

function wordsOf(text: string): Set<string> {
  return new Set(
    normalizeQuestion(text)
      .split(' ')
      .filter((word) => word.length > 2),
  );
}

export function answerOverlap(a: string, b: string): number {
  const left = wordsOf(a);
  const right = wordsOf(b);
  const union = new Set([...left, ...right]).size;
  if (union === 0) {
    return 0;
  }
  const shared = [...left].filter((word) => right.has(word)).length;
  return Math.round((shared / union) * 100) / 100;
}
