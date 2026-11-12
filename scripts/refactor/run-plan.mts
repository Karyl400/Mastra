import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { format, resolveConfig } from 'prettier';

import { extractFunction, type ExtractScope, type Selection } from './extract-function';
import { mergeImports } from './merge-imports';
import { moveSymbols } from './move-symbols';
import { repairTypeImports } from './repair-type-imports';
import { carryDebt } from './paths/carry-debt';
import { moveFiles, type FileMove } from './paths/move-files';
import { openWorkspace, type Workspace } from './workspace';

type Operation =
  | ({ op: 'extract'; file: string; name: string; scope?: ExtractScope } & Selection)
  | { op: 'move'; file: string; to: string; symbols: string[] }
  | { op: 'rename'; from: string; to: string };

type Step = Exclude<Operation, { op: 'rename' }> | { op: 'renames'; moves: FileMove[] };

function steps(plan: readonly Operation[]): Step[] {
  return plan.reduce<Step[]>((out, operation) => {
    const last = out.at(-1);
    if (operation.op !== 'rename') {
      return [...out, operation];
    }
    const move = { from: operation.from, to: operation.to };
    return last?.op === 'renames'
      ? [...out.slice(0, -1), { op: 'renames', moves: [...last.moves, move] }]
      : [...out, { op: 'renames', moves: [move] }];
  }, []);
}

function run(workspace: Workspace, step: Step): string[] {
  if (step.op === 'extract') {
    return extractFunction(workspace, step.file, step, step.name, step.scope);
  }
  if (step.op === 'move') {
    return moveSymbols(workspace, step.file, step.to, step.symbols);
  }
  const touched = moveFiles(workspace, step.moves);
  step.moves.forEach((move) => carryDebt(move.from, move.to));
  return touched;
}

async function tidy(file: string): Promise<void> {
  const options = await resolveConfig(file);
  const text = mergeImports(file, readFileSync(file, 'utf8'));
  writeFileSync(file, await format(text, { ...options, filepath: file }));
}

const plan = JSON.parse(readFileSync(process.argv[2] ?? '/dev/stdin', 'utf8')) as Operation[];
const workspace = openWorkspace();
const touched = new Set<string>();
for (const [index, step] of steps(plan).entries()) {
  const started = performance.now();
  try {
    run(workspace, step).forEach((file) => touched.add(file));
  } catch (error) {
    console.error(`Étape ${index + 1} (${step.op}) refusée : ${(error as Error).message}`);
    process.exitCode = 1;
    break;
  }
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.error(`étape ${index + 1} (${step.op}) : ${seconds} s`);
}
const alive = [...touched].filter(
  (file) => workspace.files.has(file) && /\.(m?ts|m?js)$/.test(file),
);
const repairedFiles = repairTypeImports(workspace, alive);
if (repairedFiles.length > 0) {
  console.error(`imports de type réparés : ${repairedFiles.length} fichier(s)`);
}
await Promise.all(alive.map(tidy));
console.log(
  alive
    .map((file) => relative(process.cwd(), file))
    .sort()
    .join('\n'),
);
