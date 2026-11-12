import { mkdirSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { applyChanges } from './apply-edits';
import { FORMAT, PREFERENCES, touch, type Workspace } from './workspace';

export function renameFile(workspace: Workspace, from: string, to: string): string[] {
  const source = resolve(from);
  const target = resolve(to);
  const edits = workspace.service.getEditsForFileRename(source, target, FORMAT, PREFERENCES);
  const touched = applyChanges(workspace, edits).filter((file) => file !== source);
  mkdirSync(dirname(target), { recursive: true });
  renameSync(source, target);
  workspace.files.delete(source);
  touch(workspace, target);
  return [...touched, target];
}
