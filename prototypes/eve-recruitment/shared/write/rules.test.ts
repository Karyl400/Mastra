import { describe, expect, it } from 'vitest';

import { PEOPLE } from '../people';
import { actOnEmail } from './rules';

const colleague = PEOPLE.find((p) => p.id === 'emp-chidi')!;

describe("refus d'écriture sans oracle d'existence", () => {
  it('rend le même refus à un employé pour un collègue et pour une adresse inconnue', () => {
    const known = actOnEmail('proto-employee', colleague.email);
    const unknown = actOnEmail('proto-employee', 'personne@example.test');
    expect(known).toEqual(unknown);
    expect(known.ok).toBe(false);
  });

  it("dit au manager qu'une adresse est inconnue", () => {
    const result = actOnEmail('proto-manager', 'personne@example.test');
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).toContain('Je ne trouve personne');
  });
});
