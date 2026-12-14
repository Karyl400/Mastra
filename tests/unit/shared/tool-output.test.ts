import { describe, expect, it } from 'vitest';
import { reasonSchema, refusalOutputSchema } from '../../../src/shared/agent-runtime/tool-output';

describe('schéma de sortie des outils (A2)', () => {
  it('accepte un code canonique', () => {
    expect(reasonSchema.parse('employee_not_found')).toBe('employee_not_found');
  });

  it('rejette un code hors liste, dont les trois anciens synonymes', () => {
    for (const code of ['person_not_found', 'recipient_not_found', 'person_not_resolved', 'x']) {
      expect(reasonSchema.safeParse(code).success).toBe(false);
    }
  });

  it('laisse passer les champs propres à chaque outil', () => {
    const parsed = refusalOutputSchema.parse({ status: 'refused', reason: 'forbidden', extra: 1 });
    expect(parsed).toMatchObject({ extra: 1 });
  });
});
