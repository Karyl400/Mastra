import { readFileSync } from 'node:fs';

import { breaksRules, fileDebt } from './file-debt';
import { functionUnits } from './function-units';
import { CODE_FILE, LIMITS, type FileDebt, type StructureReport } from './limits';
import { codeFiles, listDirectories } from './source-files';

function debtsOf(paths: readonly string[]): Record<string, FileDebt> {
  const entries = paths.map((path) => {
    const text = readFileSync(path, 'utf8');
    return [path, fileDebt(text, functionUnits(path, text))] as const;
  });
  return Object.fromEntries(entries.filter(([, debt]) => breaksRules(debt)));
}

export function measureStructure(roots: readonly string[]): StructureReport {
  const listings = roots.flatMap((root) => listDirectories(root));
  const counted = listings.map((dir) => ({
    path: dir.path,
    files: dir.files.filter((file) => CODE_FILE.test(file)),
  }));
  const crowded = counted
    .filter((dir) => dir.files.length > LIMITS.filesPerDirectory)
    .sort((a, b) => a.path.localeCompare(b.path));
  return {
    files: debtsOf(codeFiles(listings)),
    directories: Object.fromEntries(crowded.map((dir) => [dir.path, dir.files.length])),
  };
}
