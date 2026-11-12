import { resolve } from 'node:path';
import ts from 'typescript';

import { applyChanges } from './apply-edits';
import { FORMAT, PREFERENCES, type Workspace } from './workspace';

const REFACTOR = 'Move to file';

function declares(statement: ts.Statement, symbol: string): boolean {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.some((d) => d.name.getText() === symbol);
  }
  const name = (statement as { name?: ts.Node }).name;
  return name !== undefined && name.getText() === symbol;
}

function rangeOf(workspace: Workspace, file: string, symbol: string): ts.TextRange {
  const source = workspace.service.getProgram()?.getSourceFile(file);
  const statement = source?.statements.find((candidate) => declares(candidate, symbol));
  if (!source || !statement) {
    throw new Error(`Déclaration introuvable au premier niveau : ${symbol} dans ${file}`);
  }
  return { pos: statement.getStart(source), end: statement.getEnd() };
}

function moveOne(workspace: Workspace, file: string, target: string, symbol: string): string[] {
  const info = workspace.service.getEditsForRefactor(
    file,
    FORMAT,
    rangeOf(workspace, file, symbol),
    REFACTOR,
    REFACTOR,
    PREFERENCES,
    { targetFile: target },
  );
  if (!info) {
    throw new Error(`Déplacement refusé par TypeScript : ${symbol} de ${file}`);
  }
  return applyChanges(workspace, info.edits);
}

export function moveSymbols(
  workspace: Workspace,
  from: string,
  to: string,
  symbols: readonly string[],
): string[] {
  const file = resolve(from);
  const target = resolve(to);
  return symbols.flatMap((symbol) => moveOne(workspace, file, target, symbol));
}
