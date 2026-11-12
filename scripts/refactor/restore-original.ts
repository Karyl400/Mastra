import { readFileSync } from 'node:fs';
import ts from 'typescript';

import { writeText } from './apply-edits';
import { normalize } from './docs/docs-anchors';
import type { Workspace } from './workspace';

const NUMERIC_SEPARATOR = /(\d)_(?=\d)/g;
const EXPORTED = /^export\s/;

export function declares(statement: ts.Statement, symbol: string): boolean {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.some((d) => d.name.getText() === symbol);
  }
  const name = (statement as { name?: ts.Node }).name;
  return name !== undefined && name.getText() === symbol;
}

function comparable(code: string): string {
  return normalize(code.replace(NUMERIC_SEPARATOR, '$1').replace(EXPORTED, ''));
}

export function restoreOriginal(
  workspace: Workspace,
  target: string,
  symbol: string,
  original: string,
): boolean {
  const text = readFileSync(target, 'utf8');
  const source = ts.createSourceFile(target, text, ts.ScriptTarget.Latest, true);
  const statement = source.statements.find((candidate) => declares(candidate, symbol));
  const start = statement?.getStart(source) ?? -1;
  const printed = statement ? text.slice(start, statement.getEnd()) : '';
  if (!statement || comparable(printed) !== comparable(original)) {
    return false;
  }
  const exported = EXPORTED.test(printed) && !EXPORTED.test(original) ? 'export ' : '';
  const before = text.slice(0, start);
  const gap = before.trim() === '' || before.endsWith('\n\n') ? '' : '\n';
  writeText(workspace, target, before + gap + exported + original + text.slice(statement.getEnd()));
  return true;
}
