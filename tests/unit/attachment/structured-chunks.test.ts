import { describe, expect, it } from 'vitest';
import { chunkDocument } from '../../../src/features/attachment/domain/services/structured-chunks';
import { fuseRankings } from '../../../src/features/attachment/domain/services/rank-fusion';

describe('chunkDocument', () => {
  const text = [
    '# Congés',
    'Les congés sont de 25 jours par an.',
    '',
    '# Télétravail',
    'Deux jours par semaine.',
    '',
    'Accord du manager requis.',
  ].join('\n');

  it('coupe sur les titres et garde le titre de section', () => {
    const chunks = chunkDocument('Règlement', text, 200);
    expect(chunks.map((c) => c.section)).toEqual(['Congés', 'Télétravail']);
    expect(chunks[1]?.text).toContain('Accord du manager requis.');
  });

  it('préfixe chaque passage de « document > section » pour l’index', () => {
    const [first] = chunkDocument('Règlement', text, 200);
    expect(first?.indexed.startsWith('Règlement > Congés\n')).toBe(true);
    expect(first?.text).not.toContain('Règlement >');
  });

  it('reconnaît les titres numérotés et les titres en majuscules', () => {
    const chunks = chunkDocument('Contrat', '1.2 Durée\nUn an.\n\nRÉMUNÉRATION\nMille euros.', 200);
    expect(chunks.map((c) => c.section)).toEqual(['1.2 Durée', 'RÉMUNÉRATION']);
  });

  it('découpe une section trop longue sans perdre son titre', () => {
    const long = `# Annexe\n${'mot '.repeat(200)}`;
    const chunks = chunkDocument('Doc', long, 100);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.section === 'Annexe')).toBe(true);
    expect(chunks.map((c) => c.ordinal)).toEqual(chunks.map((_, i) => i));
  });

  it('rend une section « Début » pour un texte sans titre et rien pour un texte vide', () => {
    expect(chunkDocument('Doc', 'Juste du texte.', 200)[0]?.section).toBe('Début');
    expect(chunkDocument('Doc', '   \n ', 200)).toEqual([]);
  });
});

describe('fuseRankings', () => {
  it('fait remonter ce que les deux classements placent haut (RRF k=60)', () => {
    const fused = fuseRankings(
      [
        ['a', 'b', 'c'],
        ['c', 'b', 'd'],
      ],
      4,
    );
    expect(fused.map((r) => r.id)).toEqual(['c', 'b', 'a', 'd']);
    expect(fused[0]?.score).toBeCloseTo(1 / 63 + 1 / 61, 10);
  });

  it('respecte la limite et accepte un classement vide', () => {
    expect(fuseRankings([['a', 'b'], []], 1)).toHaveLength(1);
    expect(fuseRankings([], 3)).toEqual([]);
  });
});
