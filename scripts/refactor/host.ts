import ts from 'typescript';

const SYSTEM = {
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getDefaultLibFileName: ts.getDefaultLibFilePath,
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  readDirectory: ts.sys.readDirectory,
  directoryExists: ts.sys.directoryExists,
  getDirectories: ts.sys.getDirectories,
};

function snapshot(file: string): ts.IScriptSnapshot | undefined {
  const text = ts.sys.readFile(file);
  return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
}

export function createHost(
  files: Set<string>,
  versions: Map<string, number>,
  options: ts.CompilerOptions,
): ts.LanguageServiceHost {
  return {
    ...SYSTEM,
    getScriptFileNames: () => [...files],
    getScriptVersion: (file) => String(versions.get(file) ?? 0),
    getScriptSnapshot: snapshot,
    getCompilationSettings: () => options,
  };
}
