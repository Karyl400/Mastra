import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type ts from 'typescript';

import { touch, type Workspace } from './workspace';

function applyTextChanges(text: string, changes: readonly ts.TextChange[]): string {
  const ordered = [...changes].sort((a, b) => b.span.start - a.span.start);
  return ordered.reduce(
    (out, change) =>
      out.slice(0, change.span.start) +
      change.newText +
      out.slice(change.span.start + change.span.length),
    text,
  );
}

export function writeText(workspace: Workspace, file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  touch(workspace, file);
}

export function applyChanges(
  workspace: Workspace,
  changes: readonly ts.FileTextChanges[],
): string[] {
  return changes.map((change) => {
    const file = resolve(change.fileName);
    const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
    writeText(workspace, file, applyTextChanges(before, change.textChanges));
    return file;
  });
}
