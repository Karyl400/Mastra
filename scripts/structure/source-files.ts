import { readdirSync } from 'node:fs';
import { posix } from 'node:path';

import { CODE_FILE } from './limits';

export interface DirectoryListing {
  readonly path: string;
  readonly files: string[];
}

const SKIPPED: ReadonlySet<string> = new Set(['node_modules']);

export function listDirectories(root: string): DirectoryListing[] {
  const entries = readdirSync(root, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  const nested = entries
    .filter((entry) => entry.isDirectory() && !SKIPPED.has(entry.name))
    .flatMap((entry) => listDirectories(posix.join(root, entry.name)));
  return [{ path: root, files }, ...nested];
}

export function codeFiles(listings: readonly DirectoryListing[]): string[] {
  return listings
    .flatMap((dir) =>
      dir.files.filter((f) => CODE_FILE.test(f)).map((f) => posix.join(dir.path, f)),
    )
    .sort();
}
