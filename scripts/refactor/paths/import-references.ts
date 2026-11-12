import ts from 'typescript';

export interface ImportReference {
  readonly specifier: string;
  readonly start: number;
  readonly end: number;
}

const MOCKED = /vi\.(?:mock|doMock|importActual|importMock|unmock)\(\s*(['"])(\.{1,2}\/[^'"]+)\1/g;
const QUOTES: ReadonlySet<string> = new Set(["'", '"', '`']);

function importsOf(file: string, text: string): ImportReference[] {
  return ts.preProcessFile(text, true, true).importedFiles.map((ref) => {
    const quote = text[ref.pos] ?? '';
    const start = ref.pos + 1;
    const end = start + ref.fileName.length;
    if (!QUOTES.has(quote) || text.slice(start, end) !== ref.fileName || text[end] !== quote) {
      throw new Error(`Position d’import inattendue dans ${file} (${ref.pos}) : ${ref.fileName}`);
    }
    return { specifier: ref.fileName, start, end };
  });
}

function mocksOf(text: string): ImportReference[] {
  return [...text.matchAll(MOCKED)].map((match) => {
    const specifier = match[2] ?? '';
    const end = (match.index ?? 0) + match[0].length - 1;
    return { specifier, start: end - specifier.length, end };
  });
}

export function relativeReferences(file: string, text: string): ImportReference[] {
  return [...importsOf(file, text), ...mocksOf(text)].filter((ref) =>
    ref.specifier.startsWith('.'),
  );
}
