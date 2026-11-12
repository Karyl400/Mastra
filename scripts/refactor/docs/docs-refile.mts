import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { holderOf, loadSources, type SourceText } from './docs-anchors';

const DOCS = 'docs/conception';
const HEADING = /^(#{2,3})\s+`((?:src\/)?)([^`]+\.ts)`(.*)$/;
const ANCHOR = /^\*\*Avant\s+`(.+)`\*\*$/;

interface State {
  titled: string | null;
  declared: string | null;
  hashes: string;
  prefix: string;
}

function nextHolder(lines: readonly string[], from: number, sources: readonly SourceText[]) {
  for (let i = from; i < lines.length && !HEADING.test(lines[i]!); i += 1) {
    const anchor = ANCHOR.exec(lines[i]!);
    if (anchor) {
      return holderOf(sources, anchor[1]!);
    }
  }
  return null;
}

function onHeading(match: RegExpExecArray, upcoming: string | null, state: State): string {
  const [, hashes, prefix, path, rest] = match;
  const moved = upcoming !== null && upcoming !== path && !existsSync(join('src', path!));
  const emitted = moved ? upcoming : path!;
  Object.assign(state, { titled: emitted, declared: emitted, hashes, prefix });
  return `${hashes} \`${prefix}${emitted}\`${rest}`;
}

function onAnchor(line: string, holder: string | null, state: State): string[] {
  const target = holder ?? state.titled;
  if (target === null || target === state.declared) {
    return [line];
  }
  state.declared = target;
  return [`${state.hashes} \`${state.prefix}${target}\``, '', line];
}

function dropEmptyHeadings(lines: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const heading = HEADING.exec(lines[i]!);
    const next = lines.slice(i + 1).find((line) => line.trim() !== '');
    const following = next === undefined ? null : HEADING.exec(next);
    if (heading && following && following[1] === heading[1]) {
      i += lines[i + 1]?.trim() === '' ? 1 : 0;
      continue;
    }
    out.push(lines[i]!);
  }
  return out;
}

function refilePage(text: string, sources: readonly SourceText[]): string {
  const lines = text.split('\n');
  const state: State = { titled: null, declared: null, hashes: '##', prefix: '' };
  const out = lines.flatMap((line, index) => {
    const heading = HEADING.exec(line);
    if (heading) {
      return [onHeading(heading, nextHolder(lines, index + 1, sources), state)];
    }
    const anchor = ANCHOR.exec(line);
    return anchor ? onAnchor(line, holderOf(sources, anchor[1]!), state) : [line];
  });
  return dropEmptyHeadings(out).join('\n');
}

const sources = loadSources();
const pages = readdirSync(DOCS).filter((name) => name.endsWith('.md') && name !== 'README.md');
for (const page of pages) {
  const path = join(DOCS, page);
  const before = readFileSync(path, 'utf8');
  const after = refilePage(before, sources);
  if (after !== before) {
    writeFileSync(path, after);
    console.log(`recalé : ${path}`);
  }
}
