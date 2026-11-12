import ts from 'typescript';

interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

function namedOnly(statement: ts.Statement): statement is ts.ImportDeclaration {
  const clause = ts.isImportDeclaration(statement) ? statement.importClause : undefined;
  return (
    !!clause && !clause.name && !!clause.namedBindings && ts.isNamedImports(clause.namedBindings)
  );
}

function groupsOf(source: ts.SourceFile): ts.ImportDeclaration[][] {
  const groups = new Map<string, ts.ImportDeclaration[]>();
  for (const statement of source.statements.filter(namedOnly)) {
    const kind = statement.importClause?.isTypeOnly ? 'type' : 'value';
    const key = `${kind}:${(statement.moduleSpecifier as ts.StringLiteral).text}`;
    groups.set(key, [...(groups.get(key) ?? []), statement]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

function editsFor(source: ts.SourceFile, group: readonly ts.ImportDeclaration[]): Edit[] {
  const [head, ...rest] = group as [ts.ImportDeclaration, ...ts.ImportDeclaration[]];
  const names = group.flatMap((declaration) =>
    (declaration.importClause?.namedBindings as ts.NamedImports).elements.map((e) =>
      e.getText(source),
    ),
  );
  const typeOnly = head.importClause?.isTypeOnly ? 'type ' : '';
  const from = head.moduleSpecifier.getText(source);
  const merged = `import ${typeOnly}{ ${[...new Set(names)].join(', ')} } from ${from};`;
  return [
    { start: head.getStart(source), end: head.getEnd(), text: merged },
    ...rest.map((d) => ({ start: d.getFullStart(), end: d.getEnd(), text: '' })),
  ];
}

export function mergeImports(file: string, text: string): string {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  return groupsOf(source)
    .flatMap((group) => editsFor(source, group))
    .sort((a, b) => b.start - a.start)
    .reduce((out, edit) => out.slice(0, edit.start) + edit.text + out.slice(edit.end), text);
}
