/* eslint-disable sonarjs/no-os-command-from-path -- outil de poste : `git` et `tar` du développeur, arguments passés sans shell */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = '.equivalence';
const COMPLETE = '.complete';

export function referenceTree(ref: string, paths: readonly string[]): string {
  const commit = execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
    encoding: 'utf8',
  }).trim();
  const dir = resolve(ROOT, commit.slice(0, 12));
  if (!existsSync(join(dir, COMPLETE))) {
    mkdirSync(dir, { recursive: true });
    const archive = execFileSync('git', ['archive', commit, ...paths], {
      maxBuffer: 256 * 1024 * 1024,
    });
    execFileSync('tar', ['-x', '-C', dir], { input: archive });
    writeFileSync(join(dir, COMPLETE), `${commit}\n`);
  }
  return dir;
}
