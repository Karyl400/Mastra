import { describe, it, expect } from 'vitest';

import { countUngroundedEntities } from '../../../src/shared/observability/ungrounded-entities';

const TOOL = JSON.stringify([
  { email: 'awa.traore@kisso.com', startDate: '2026-08-24', channel: 'C0BMLKC4S5T', count: 31 },
]);

describe('countUngroundedEntities', () => {
  it.each([
    'Son adresse est awa.traore@kisso.com.',
    'Elle commence le 24 août.',
    'Elle commence le lundi 24 août 2026.',
    'Elle commence le 2026-08-24.',
    'J’ai lu 31 messages.',
    'Voir <#C0BMLKC4S5T|kisso-hq>.',
  ])('ancrée : %s', (answer) => {
    const result = countUngroundedEntities(answer, TOOL);
    expect(result.checked).toBeGreaterThan(0);
    expect(result.missing).toBe(0);
  });

  it.each([
    'Son adresse est awa@kisso.com.',
    'Elle commence le 25 août.',
    'Elle commence le 2026-09-01.',
    'J’ai lu 45 messages.',
    'Voir <#C0OTHER123|random>.',
  ])('non ancrée : %s', (answer) => {
    expect(countUngroundedEntities(answer, TOOL).missing).toBe(1);
  });

  it('ne compte pas les chiffres isolés ni les morceaux de date ou d’email', () => {
    const result = countUngroundedEntities('Le 24 août, 3 personnes : awa.traore@kisso.com', TOOL);
    expect(result).toEqual({ checked: 2, missing: 0 });
  });

  it('un tour sans outil n’est pas contrôlé', () => {
    expect(countUngroundedEntities('Le 25 août, 45 messages.', null)).toEqual({
      checked: 0,
      missing: 0,
    });
  });

  it('les accents et la casse ne cassent pas la correspondance', () => {
    const tool = JSON.stringify({ when: '1er décembre' });
    expect(countUngroundedEntities('Le 1er Decembre.', tool)).toEqual({ checked: 1, missing: 0 });
  });
});
