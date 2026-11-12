import { resolve } from 'node:path';
import type ts from 'typescript';

import { applyChanges } from './apply-edits';
import { declares, restoreOriginal } from './restore-original';
import { FORMAT, PREFERENCES, type Workspace } from './workspace';

const REFACTOR = 'Move to file';

function locate(workspace: Workspace, file: string, symbol: string) {
  const source = workspace.service.getProgram()?.getSourceFile(file);
  const statement = source?.statements.find((candidate) => declares(candidate, symbol));
  if (!source || !statement) {
    throw new Error(`Déclaration introuvable au premier niveau : ${symbol} dans ${file}`);
  }
  const range: ts.TextRange = { pos: statement.getStart(source), end: statement.getEnd() };
  return { range, text: source.text.slice(range.pos, range.end) };
}

function moveOne(workspace: Workspace, file: string, target: string, symbol: string): string[] {
  const { range, text } = locate(workspace, file, symbol);
  const info = workspace.service.getEditsForRefactor(
    file,
    FORMAT,
    range,
    REFACTOR,
    REFACTOR,
    PREFERENCES,
    { targetFile: target },
  );
  if (!info) {
    throw new Error(`Déplacement refusé par TypeScript : ${symbol} de ${file}`);
  }
  const touched = applyChanges(workspace, info.edits);
  if (!restoreOriginal(workspace, target, symbol, text)) {
    console.error(`Texte réimprimé par TypeScript conservé pour ${symbol} : à relire.`);
  }
  return touched;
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
