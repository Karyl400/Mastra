import { readFileSync } from 'node:fs';

import { codeFiles, listDirectories } from '../../structure/source-files';

export interface SourceText {
  readonly path: string;
  readonly normalized: string;
}

const MIN_ANCHOR_LENGTH = 12;

export function normalize(code: string): string {
  let out = code.replace(/\s+/g, '').replace(/['"`]/g, '"');
  let previous: string;
  do {
    previous = out;
    out = out.replace(/,(?=[)\]}>])/g, '');
  } while (out !== previous);
  let end = out.length;
  while (end > 0 && out[end - 1] === ',') {
    end -= 1;
  }
  return out.slice(0, end);
}

export function loadSources(root = 'src'): SourceText[] {
  return codeFiles(listDirectories(root))
    .filter((path) => path.endsWith('.ts'))
    .map((path) => ({
      path: path.slice(root.length + 1),
      normalized: normalize(readFileSync(path, 'utf8')),
    }));
}

export function holderOf(sources: readonly SourceText[], anchor: string): string | null {
  const needle = normalize(anchor);
  if (needle.length < MIN_ANCHOR_LENGTH) {
    return null;
  }
  const holders = sources.filter((source) => source.normalized.includes(needle));
  return holders.length === 1 ? holders[0]!.path : null;
}
