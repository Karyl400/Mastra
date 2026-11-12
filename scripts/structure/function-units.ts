import ts from 'typescript';

import type { FunctionUnit } from './limits';

const FUNCTION_KINDS: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.FunctionExpression,
  ts.SyntaxKind.ArrowFunction,
  ts.SyntaxKind.MethodDeclaration,
  ts.SyntaxKind.Constructor,
  ts.SyntaxKind.GetAccessor,
  ts.SyntaxKind.SetAccessor,
]);

function hasBody(node: ts.Node): boolean {
  return FUNCTION_KINDS.has(node.kind) && (node as { body?: unknown }).body !== undefined;
}

function holderName(parent: ts.Node | undefined): string | null {
  const holds =
    parent !== undefined &&
    (ts.isVariableDeclaration(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isPropertyDeclaration(parent));
  return holds ? parent.name.getText() : null;
}

function unitName(node: ts.Node): string | null {
  if (ts.isConstructorDeclaration(node)) {
    return 'constructor';
  }
  const own = (node as { name?: ts.Node }).name?.getText() ?? null;
  const anonymousForm = ts.isArrowFunction(node) || ts.isFunctionExpression(node);
  return anonymousForm ? (holderName(node.parent) ?? own) : own;
}

function collect(source: ts.SourceFile, node: ts.Node, units: FunctionUnit[]): void {
  if (hasBody(node)) {
    const start = source.getLineAndCharacterOfPosition(node.getStart(source)).line;
    const end = source.getLineAndCharacterOfPosition(node.getEnd()).line;
    units.push({ name: unitName(node), line: start + 1, lines: end - start + 1 });
  }
  ts.forEachChild(node, (child) => collect(source, child, units));
}

export function functionUnits(path: string, text: string): FunctionUnit[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const units: FunctionUnit[] = [];
  collect(source, source, units);
  return units;
}
