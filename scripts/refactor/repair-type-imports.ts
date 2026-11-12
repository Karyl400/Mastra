import { readFileSync } from 'node:fs';
import ts from 'typescript';

import { writeText } from './apply-edits';
import type { Workspace } from './workspace';

const MUST_BE_TYPE = 1484;
const USED_AS_VALUE = 1361;

function flaggedNames(diagnostics: readonly ts.Diagnostic[], code: number): Set<string> {
  const names = diagnostics
    .filter((d) => d.code === code)
    .map((d) => /'([^']+)'/.exec(ts.flattenDiagnosticMessageText(d.messageText, ' '))?.[1]);
  return new Set(names.filter((name): name is string => name !== undefined));
}

function specifiers(source: ts.SourceFile): ts.ImportSpecifier[] {
  return source.statements.filter(ts.isImportDeclaration).flatMap((declaration) => {
    const bindings = declaration.importClause?.namedBindings;
    return bindings && ts.isNamedImports(bindings) ? [...bindings.elements] : [];
  });
}

function repaired(file: string, text: string, diagnostics: readonly ts.Diagnostic[]): string {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const [types, values] = [
    flaggedNames(diagnostics, MUST_BE_TYPE),
    flaggedNames(diagnostics, USED_AS_VALUE),
  ];
  const edits = specifiers(source).flatMap((spec) => {
    const start = spec.getStart(source);
    if (types.has(spec.name.text) && !spec.isTypeOnly) {
      return [{ start, end: start, text: 'type ' }];
    }
    return values.has(spec.name.text) && spec.isTypeOnly
      ? [{ start, end: spec.name.getStart(source), text: '' }]
      : [];
  });
  return edits
    .sort((a, b) => b.start - a.start)
    .reduce((out, edit) => out.slice(0, edit.start) + edit.text + out.slice(edit.end), text);
}

export function repairTypeImports(workspace: Workspace, files: readonly string[]): string[] {
  return files.filter((file) => {
    const diagnostics = workspace.service
      .getSemanticDiagnostics(file)
      .filter((d) => d.code === MUST_BE_TYPE || d.code === USED_AS_VALUE);
    if (diagnostics.length === 0) {
      return false;
    }
    writeText(workspace, file, repaired(file, readFileSync(file, 'utf8'), diagnostics));
    return true;
  });
}
