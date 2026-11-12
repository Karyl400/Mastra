import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ENFORCED_ROOTS, type StructureReport } from './limits';
import { measureStructure } from './measure';
import { ratchet } from './ratchet';

const BASELINE_PATH = fileURLToPath(new URL('./baseline.json', import.meta.url));
const EMPTY: StructureReport = { files: {}, directories: {} };

function readBaseline(): StructureReport {
  return existsSync(BASELINE_PATH)
    ? (JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as StructureReport)
    : EMPTY;
}

function summary(report: StructureReport): string {
  const debts = Object.values(report.files);
  const count = (key: 'lines' | 'functions') => debts.filter((debt) => debt[key]).length;
  const long = debts.reduce((total, debt) => total + (debt.longFunctions ?? 0), 0);
  return [
    `fichiers hors règles : ${debts.length}`,
    `  au-dessus de 100 lignes : ${count('lines')}`,
    `  plus de 5 fonctions : ${count('functions')}`,
    `fonctions au-dessus de 20 lignes : ${long}`,
    `dossiers au-dessus de 10 fichiers : ${Object.keys(report.directories).length}`,
  ].join('\n');
}

function write(current: StructureReport, worse: readonly string[]): number {
  if (worse.length > 0 && existsSync(BASELINE_PATH)) {
    console.error(`Refus : ${worse.length} écart(s) AGGRAVÉ(S)\n  ${worse.join('\n  ')}`);
    return 1;
  }
  writeFileSync(BASELINE_PATH, `${JSON.stringify(current, null, 2)}\n`);
  console.log('Liste des écarts réécrite.');
  return 0;
}

const current = measureStructure(ENFORCED_ROOTS);
const verdict = ratchet(readBaseline(), current);
console.log(summary(current));
if (process.argv.includes('--write')) {
  process.exit(write(current, verdict.worse));
}
console.log(
  `aggravés : ${verdict.worse.length} · améliorés à consigner : ${verdict.better.length}`,
);
process.exit(verdict.worse.length + verdict.better.length > 0 ? 1 : 0);
