import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { touch, type Workspace } from '../workspace';
import { relativeReferences } from './import-references';
import { createResolver, specifierFor, type Resolver } from './module-paths';

export interface FileMove {
  readonly from: string;
  readonly to: string;
}

function checkedMoves(moves: readonly FileMove[]): Map<string, string> {
  const map = new Map<string, string>();
  const targets = new Set<string>();
  for (const move of moves) {
    const [from, to] = [resolve(move.from), resolve(move.to)];
    if (!existsSync(from) || existsSync(to) || targets.has(to) || map.has(from)) {
      throw new Error(`Déplacement refusé : ${move.from} → ${move.to}`);
    }
    map.set(from, to);
    targets.add(to);
  }
  return map;
}

function rewritten(file: string, moves: Map<string, string>, resolver: Resolver): string {
  const text = readFileSync(file, 'utf8');
  const importer = moves.get(file) ?? file;
  const edits = relativeReferences(file, text).flatMap((ref) => {
    const target = resolver(ref.specifier, file);
    if (target === null || (!moves.has(file) && !moves.has(target))) {
      return [];
    }
    const next = specifierFor(importer, moves.get(target) ?? target, ref.specifier);
    return next === ref.specifier ? [] : [{ ...ref, next }];
  });
  return edits
    .sort((a, b) => b.start - a.start)
    .reduce((out, edit) => out.slice(0, edit.start) + edit.next + out.slice(edit.end), text);
}

function plannedTexts(workspace: Workspace, moves: Map<string, string>): Map<string, string> {
  const resolver = createResolver(workspace.options);
  const changed = new Map<string, string>();
  for (const file of [...workspace.files].filter((path) => existsSync(path))) {
    const next = rewritten(file, moves, resolver);
    if (next !== readFileSync(file, 'utf8')) {
      changed.set(file, next);
    }
  }
  return changed;
}

export function moveFiles(workspace: Workspace, moves: readonly FileMove[]): string[] {
  const map = checkedMoves(moves);
  const changed = plannedTexts(workspace, map);
  changed.forEach((text, file) => writeFileSync(file, text));
  for (const [from, to] of map) {
    mkdirSync(dirname(to), { recursive: true });
    renameSync(from, to);
    workspace.files.delete(from);
  }
  const touched = [...new Set([...changed.keys()].map((file) => map.get(file) ?? file))];
  [...touched, ...map.values()].forEach((file) => touch(workspace, file));
  return [...new Set([...touched, ...map.values()])];
}
