import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

import { applyChanges, writeText } from './apply-edits';
import { FORMAT, PREFERENCES, type Workspace } from './workspace';

const REFACTOR = 'Extract Symbol';
const GENERATED = /\bnew(?:Function|Method)(?:_\d)?\d*\b/g;

export type ExtractScope = 'module' | 'class' | 'inner';

const SCOPE_HINT: Record<ExtractScope, RegExp> = {
  module: /function in (module|global) scope/,
  class: /method in class/,
  inner: /inner function in/,
};

export interface Selection {
  readonly lines: readonly [number, number];
  readonly start?: string;
  readonly end?: string;
}

function lineRange(source: ts.SourceFile, selection: Selection): ts.TextRange {
  const starts = source.getLineStarts();
  const [first, last] = selection.lines;
  const head = source.text.slice(starts[first - 1], starts[first]);
  const tail = source.text.slice(starts[last - 1], starts[last]);
  const from = selection.start
    ? head.indexOf(selection.start)
    : head.length - head.trimStart().length;
  const to = selection.end
    ? tail.lastIndexOf(selection.end) + selection.end.length
    : tail.trimEnd().length;
  return { pos: starts[first - 1]! + from, end: starts[last - 1]! + to };
}

function refusal(offered: readonly ts.RefactorActionInfo[]): string {
  const seen = offered.map((a) => `${a.description} [${a.notApplicableReason ?? 'ok'}]`);
  return seen.join(' | ') || 'rien d’offert';
}

function pickAction(
  workspace: Workspace,
  file: string,
  range: ts.TextRange,
  scope: ExtractScope,
): string {
  const offered = workspace.service
    .getApplicableRefactors(file, range, PREFERENCES)
    .filter((refactor) => refactor.name === REFACTOR)
    .flatMap((refactor) => refactor.actions);
  const action = offered.find(
    (candidate) => !candidate.notApplicableReason && SCOPE_HINT[scope].test(candidate.description),
  );
  if (!action) {
    throw new Error(`Extraction impossible (${scope}) dans ${file} : ${refusal(offered)}`);
  }
  return action.name;
}

function editsFor(
  workspace: Workspace,
  file: string,
  range: ts.TextRange,
  scope: ExtractScope,
): readonly ts.FileTextChanges[] {
  const action = pickAction(workspace, file, range, scope);
  const info = workspace.service.getEditsForRefactor(
    file,
    FORMAT,
    range,
    REFACTOR,
    action,
    PREFERENCES,
  );
  return info?.edits ?? [];
}

export function extractFunction(
  workspace: Workspace,
  path: string,
  selection: Selection,
  name: string,
  scope: ExtractScope = 'module',
): string[] {
  const file = resolve(path);
  const source = workspace.service.getProgram()?.getSourceFile(file);
  if (!source) {
    throw new Error(`Fichier hors du projet : ${path}`);
  }
  const range = lineRange(source, selection);
  const touched = applyChanges(workspace, editsFor(workspace, file, range, scope));
  writeText(workspace, file, readFileSync(file, 'utf8').replace(GENERATED, name));
  return touched;
}
