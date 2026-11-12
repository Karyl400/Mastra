import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

import type { FileDebt, StructureReport } from '../../structure/limits';

const BASELINE = 'scripts/structure/baseline.json';

function repoPath(path: string): string {
  return relative(process.cwd(), resolve(path)).split(sep).join('/');
}

export function carryDebt(from: string, to: string): void {
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as StructureReport;
  const files: Record<string, FileDebt> = { ...baseline.files };
  const debt = files[repoPath(from)];
  if (!debt) {
    return;
  }
  delete files[repoPath(from)];
  files[repoPath(to)] = debt;
  writeFileSync(BASELINE, `${JSON.stringify({ ...baseline, files }, null, 2)}\n`);
}
