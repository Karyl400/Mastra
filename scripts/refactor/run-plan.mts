import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { format, resolveConfig } from 'prettier';

import { extractFunction, type ExtractScope, type Selection } from './extract-function';
import { moveSymbols } from './move-symbols';
import { renameFile } from './rename-file';
import { openWorkspace, type Workspace } from './workspace';

type Operation =
  | ({ op: 'extract'; file: string; name: string; scope?: ExtractScope } & Selection)
  | { op: 'move'; file: string; to: string; symbols: string[] }
  | { op: 'rename'; from: string; to: string };

function run(workspace: Workspace, operation: Operation): string[] {
  if (operation.op === 'extract') {
    return extractFunction(workspace, operation.file, operation, operation.name, operation.scope);
  }
  if (operation.op === 'move') {
    return moveSymbols(workspace, operation.file, operation.to, operation.symbols);
  }
  return renameFile(workspace, operation.from, operation.to);
}

async function tidy(file: string): Promise<void> {
  const options = await resolveConfig(file);
  const text = readFileSync(file, 'utf8');
  writeFileSync(file, await format(text, { ...options, filepath: file }));
}

const plan = JSON.parse(readFileSync(process.argv[2] ?? '/dev/stdin', 'utf8')) as Operation[];
const workspace = openWorkspace();
const touched = new Set<string>();
plan.forEach((operation, index) => {
  try {
    run(workspace, operation).forEach((file) => touched.add(file));
  } catch (error) {
    console.error(`Opération ${index + 1} (${operation.op}) : ${(error as Error).message}`);
    process.exitCode = 1;
  }
});
const alive = [...touched].filter(
  (file) => workspace.files.has(file) && /\.(m?ts|m?js)$/.test(file),
);
await Promise.all(alive.map(tidy));
console.log(
  alive
    .map((file) => relative(process.cwd(), file))
    .sort()
    .join('\n'),
);
