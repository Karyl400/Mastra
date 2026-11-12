import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { codeFiles, listDirectories } from '../../../scripts/structure/source-files';

/**
 * Un `vi.mock` dont le chemin ne résout plus NE FAIT PAS échouer son test : Vitest enregistre la
 * doublure pour un module que personne n'importe, et le test charge le vrai — base de données et
 * journal compris. Constaté le 2026-11-12 par un test sonde, avant le premier déplacement de
 * fichier du refactor (ADR-008). Le symptôme d'un tel chemin périmé n'est pas un rouge mais une
 * lenteur, ou une écriture dans `data/kisso.db`.
 *
 * Le service de langage réécrit les `import` (statiques et dynamiques) quand un fichier bouge ;
 * il ne touche jamais ces chaînes. Ce test les vérifie toutes.
 */

const MOCKED = /vi\.(?:mock|doMock|importActual|importMock|unmock)\(\s*(['"])(\.{1,2}\/[^'"]+)\1/g;
const CANDIDATES = ['', '.ts', '.mts', '.js', '.mjs', '/index.ts'];

function relativeSpecifiers(text: string): string[] {
  return [...text.matchAll(MOCKED)].map((match) => match[2] ?? '');
}

function resolves(file: string, specifier: string): boolean {
  const base = resolve(dirname(file), specifier);
  return CANDIDATES.some((ext) => existsSync(base + ext) && statSync(base + ext).isFile());
}

const SELF = 'tests/unit/quality/mock-paths-resolve.test.ts';
const TEST_FILES = codeFiles(listDirectories('tests')).filter((file) => file !== SELF);

describe('chemins de doublure (vi.mock)', () => {
  it('chaque chemin relatif de vi.mock désigne un fichier qui existe', () => {
    const stale = TEST_FILES.flatMap((file) =>
      relativeSpecifiers(readFileSync(file, 'utf8'))
        .filter((specifier) => !resolves(file, specifier))
        .map((specifier) => `${file} → ${specifier}`),
    );
    expect(stale).toEqual([]);
  });

  it('le motif reconnaît les formes employées, et le dépôt en contient', () => {
    const sample = `vi.mock('../a/b', () => ({})); vi.doMock("./c"); vi.importActual('../d');`;
    expect(relativeSpecifiers(sample)).toEqual(['../a/b', './c', '../d']);
    const found = TEST_FILES.flatMap((file) => relativeSpecifiers(readFileSync(file, 'utf8')));
    expect(found.length).toBeGreaterThan(0);
  });
});
