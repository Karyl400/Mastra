import { resolve } from 'node:path';
import ts from 'typescript';

import { createHost } from './host';

export interface Workspace {
  readonly service: ts.LanguageService;
  readonly files: Set<string>;
  readonly versions: Map<string, number>;
  readonly options: ts.CompilerOptions;
}

export const FORMAT: ts.FormatCodeSettings = {
  indentSize: 2,
  tabSize: 2,
  convertTabsToSpaces: true,
  newLineCharacter: '\n',
  semicolons: ts.SemicolonPreference.Insert,
};

export const PREFERENCES: ts.UserPreferences = {
  quotePreference: 'single',
  importModuleSpecifierPreference: 'relative',
  importModuleSpecifierEnding: 'minimal',
  allowTextChangesInNewFiles: true,
  provideRefactorNotApplicableReason: true,
};

export function openWorkspace(configPath = 'tsconfig.json'): Workspace {
  const parsed = ts.getParsedCommandLineOfConfigFile(resolve(configPath), undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    },
  });
  if (!parsed) {
    throw new Error(`Configuration illisible : ${configPath}`);
  }
  const files = new Set(parsed.fileNames.map((file) => resolve(file)));
  const versions = new Map<string, number>();
  const host = createHost(files, versions, parsed.options);
  const service = ts.createLanguageService(host, ts.createDocumentRegistry());
  return { service, files, versions, options: parsed.options };
}

export function touch(workspace: Workspace, file: string): void {
  workspace.files.add(file);
  workspace.versions.set(file, (workspace.versions.get(file) ?? 0) + 1);
}
