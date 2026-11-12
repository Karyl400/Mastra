import { describe, it, expect } from 'vitest';

import {
  histogram,
  judge,
  LATENCY_BOUNDS_MS,
  percentile,
} from '../../../src/features/observability/domain/services/kit/signal-stats';

describe('percentile — sur les événements individuels (leçon 03 §3.4)', () => {
  it('méthode du rang le plus proche', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(values, 50)).toBe(5);
    expect(percentile(values, 95)).toBe(10);
    expect(percentile(values, 99)).toBe(10);
  });

  it('une moyenne de 100 peut cacher une queue à 5000', () => {
    const values = [...Array(99).fill(50), 5000];
    expect(percentile(values, 50)).toBe(50);
    expect(percentile(values, 99)).toBe(50);
    expect(percentile(values, 100)).toBe(5000);
  });

  it('vide → null, jamais zéro', () => {
    expect(percentile([], 95)).toBeNull();
  });
});

describe('histogram', () => {
  it('compte par borne, la dernière classe est ouverte', () => {
    expect(histogram([1000, 3000, 30000], LATENCY_BOUNDS_MS)).toEqual([
      { le: 2000, count: 1 },
      { le: 5000, count: 1 },
      { le: 10000, count: 0 },
      { le: 15000, count: 0 },
      { le: 25000, count: 0 },
      { le: null, count: 1 },
    ]);
  });
});

describe('judge', () => {
  const def = {
    minSample: 20,
    thresholds: { warn: 15000, critical: 25000, direction: 'above' as const, justification: 'x' },
  };

  it('sous l’échantillon minimal : gris, jamais vert', () => {
    expect(judge(1000, 4, def)).toBe('insufficient_sample');
  });

  it('aucune valeur : rien encore', () => {
    expect(judge(null, 0, def)).toBe('no_data_yet');
  });

  it('seuils au-dessus', () => {
    expect(judge(10000, 30, def)).toBe('ok');
    expect(judge(16000, 30, def)).toBe('warn');
    expect(judge(26000, 30, def)).toBe('critical');
  });

  it('seuils en dessous', () => {
    const below = {
      minSample: 0,
      thresholds: { warn: 3, critical: 2, direction: 'below' as const, justification: 'x' },
    };
    expect(judge(3, 1, below)).toBe('ok');
    expect(judge(2.5, 1, below)).toBe('warn');
    expect(judge(1, 1, below)).toBe('critical');
  });

  it('sans seuil : ok dès qu’il y a une valeur', () => {
    expect(judge(5, 1, { minSample: 0, thresholds: null })).toBe('ok');
  });
});
