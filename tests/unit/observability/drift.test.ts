import { describe, it, expect } from 'vitest';

import {
  jensenShannon,
  ksStatistic,
} from '../../../src/features/observability/domain/services/drift/drift';

describe('jensenShannon (base 2, entre 0 et 1)', () => {
  it('0 pour deux répartitions identiques, 1 pour deux disjointes', () => {
    expect(jensenShannon({ a: 5, b: 5 }, { a: 1, b: 1 })).toBeCloseTo(0);
    expect(jensenShannon({ a: 3 }, { b: 3 })).toBeCloseTo(1);
  });

  it('null si un côté est vide', () => {
    expect(jensenShannon({}, { a: 1 })).toBeNull();
  });
});

describe('ksStatistic', () => {
  it('0 pour deux échantillons égaux, 1 pour deux séparés', () => {
    expect(ksStatistic([1, 2, 3], [1, 2, 3])).toBe(0);
    expect(ksStatistic([1, 2, 3], [10, 11, 12])).toBe(1);
  });

  it('null si un côté est vide', () => {
    expect(ksStatistic([], [1])).toBeNull();
  });
});
