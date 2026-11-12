import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import { countLines, fileDebt } from '../../../scripts/structure/file-debt';
import { functionUnits } from '../../../scripts/structure/function-units';
import { ENFORCED_ROOTS, type StructureReport } from '../../../scripts/structure/limits';
import { measureStructure } from '../../../scripts/structure/measure';
import { ratchet } from '../../../scripts/structure/ratchet';

/*
 * Les quatre règles de structure (docs/adr/008-regles-de-structure-du-code.md) : 100 lignes et 5 fonctions par fichier,
 * 20 lignes par fonction, 10 fichiers par dossier.
 *
 * `scripts/structure/baseline.json` est la liste des écarts CONNUS au jour où la règle a été
 * posée. Ce test la tient dans les deux sens : rien ne s'y ajoute, rien n'y grandit, et un écart
 * résorbé doit en sortir. Elle ne peut donc que rétrécir.
 */
const baseline = JSON.parse(
  readFileSync('scripts/structure/baseline.json', 'utf8'),
) as StructureReport;

describe('les quatre règles de structure', () => {
  const verdict = ratchet(baseline, measureStructure(ENFORCED_ROOTS));

  it('aucun écart nouveau, aucun écart aggravé', () => {
    expect(
      verdict.worse,
      'Ces fichiers ou dossiers enfreignent les règles de structure plus qu’avant. Découpe-les : ' +
        'la liste des écarts ne s’allonge pas.',
    ).toEqual([]);
  });

  it('la liste des écarts est à jour', () => {
    expect(
      verdict.better,
      'Ces écarts ont diminué ou disparu : consigne-le avec `npm run structure -- --write`.',
    ).toEqual([]);
  });
});

describe('mesure des règles — contrôles positifs', () => {
  const sample = [
    'export function named() {',
    '  return [1, 2].map((n) => n + 1);',
    '}',
    'const held = () => 1;',
    'class Box {',
    '  constructor() {}',
    '  get size() {',
    '    return 1;',
    '  }',
    '}',
    '',
  ].join('\n');

  it('compte les fonctions nommées, pas les rappels anonymes', () => {
    const units = functionUnits('sample.ts', sample);
    expect(units.filter((unit) => unit.name !== null).map((unit) => unit.name)).toEqual([
      'named',
      'held',
      'constructor',
      'size',
    ]);
    expect(units.filter((unit) => unit.name === null)).toHaveLength(1);
  });

  it('mesure une fonction de sa signature à son accolade fermante', () => {
    expect(functionUnits('sample.ts', sample)[0]).toMatchObject({ line: 1, lines: 3 });
  });

  it('compte les lignes physiques, sans la fin de fichier', () => {
    expect(countLines('a\nb\n')).toBe(2);
    expect(countLines('a\n\nb')).toBe(3);
    expect(countLines('')).toBe(0);
  });

  it('un fichier dans les limites ne porte aucun écart', () => {
    expect(fileDebt(sample, functionUnits('sample.ts', sample))).toEqual({});
  });

  it('reconnaît chacun des trois écarts de fichier', () => {
    const long = `function f() {\n${'  step();\n'.repeat(25)}}\n`;
    const many = Array.from({ length: 6 }, (_, i) => `function f${i}() {}`).join('\n');
    expect(fileDebt(long, functionUnits('a.ts', long))).toEqual({ longFunctions: 1, longest: 27 });
    expect(fileDebt(many, functionUnits('b.ts', many))).toEqual({ functions: 6 });
    expect(fileDebt('x\n'.repeat(101), [])).toEqual({ lines: 101 });
  });

  it('le cliquet distingue aggravé, amélioré et inchangé', () => {
    const before: StructureReport = {
      files: { a: { lines: 120 }, b: { lines: 130 } },
      directories: { d: 12 },
    };
    const after: StructureReport = {
      files: { a: { lines: 125 }, c: { functions: 6 } },
      directories: { d: 11 },
    };
    expect(ratchet(before, after)).toEqual({ worse: ['a', 'c'], better: ['b', 'd/'] });
    expect(ratchet(before, before)).toEqual({ worse: [], better: [] });
  });
});
