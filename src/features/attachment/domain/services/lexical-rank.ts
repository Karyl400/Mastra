const MIN_TERM_LENGTH = 2;

export function foldedTerms(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length >= MIN_TERM_LENGTH);
}

export function rankLexically(query: string, documents: readonly string[]): number[] {
  const queryTerms = new Set(foldedTerms(query));
  const tokenized = documents.map((doc) => foldedTerms(doc));
  const idf = new Map<string, number>();
  for (const term of queryTerms) {
    const containing = tokenized.filter((tokens) => tokens.includes(term)).length;
    idf.set(term, Math.log(1 + (documents.length - containing + 0.5) / (containing + 0.5)));
  }
  const scores = tokenized.map((tokens) => {
    let score = 0;
    for (const term of queryTerms) {
      const frequency = tokens.filter((token) => token === term).length;
      score += (idf.get(term) ?? 0) * (frequency / (frequency + 1.2));
    }
    return score;
  });
  return scores
    .map((score, index) => ({ score, index }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ index }) => index);
}
