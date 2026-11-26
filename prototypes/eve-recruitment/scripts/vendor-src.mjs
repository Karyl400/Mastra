import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoSrc = resolve(root, '../../src');
const vendorSrc = join(root, 'vendor/src');
const SPEC = /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (name === 'node_modules' || name === 'vendor' || name.startsWith('.')) return [];
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function resolveTs(from, spec) {
  const base = resolve(dirname(from), spec);
  return [`${base}.ts`, join(base, 'index.ts')].find((p) => existsSync(p)) ?? null;
}

function importsOf(file) {
  return [...readFileSync(file, 'utf8').matchAll(SPEC)].map((m) => m[1]);
}

const own = ['agents', 'shared']
  .flatMap((d) => walk(join(root, d)))
  .filter((f) => f.endsWith('.ts'));
const queue = [];
for (const file of own) {
  for (const spec of importsOf(file)) {
    const ts = resolveTs(file, spec);
    if (ts?.startsWith(`${repoSrc}/`)) queue.push(ts);
    if (ts?.startsWith(`${vendorSrc}/`)) queue.push(join(repoSrc, relative(vendorSrc, ts)));
  }
}
const seen = new Set();
while (queue.length) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  for (const spec of importsOf(file)) {
    const ts = resolveTs(file, spec);
    if (ts?.startsWith(`${repoSrc}/`)) queue.push(ts);
  }
}
rmSync(join(root, 'vendor'), { recursive: true, force: true });
for (const file of seen) {
  const dest = join(vendorSrc, relative(repoSrc, file));
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(file, dest);
}
let rewritten = 0;
for (const file of own) {
  const text = readFileSync(file, 'utf8');
  const next = text.replace(
    /((?:\.\.\/)+)src\//g,
    () => `${relative(dirname(file), vendorSrc) || '.'}/`,
  );
  if (next !== text) {
    writeFileSync(file, next);
    rewritten += 1;
  }
}
console.log(`vendored ${seen.size} files, rewrote ${rewritten} importers`);
