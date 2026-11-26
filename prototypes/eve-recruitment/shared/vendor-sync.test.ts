import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const vendor = new URL('../vendor/src', import.meta.url).pathname;
const original = new URL('../../../src', import.meta.url).pathname;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

describe('code copié depuis src/', () => {
  it("reste identique à l'original", () => {
    const drifted = filesUnder(vendor).filter((file) => {
      const source = join(original, relative(vendor, file));
      return readFileSync(file, 'utf8') !== readFileSync(source, 'utf8');
    });
    expect(drifted).toEqual([]);
  });
});
