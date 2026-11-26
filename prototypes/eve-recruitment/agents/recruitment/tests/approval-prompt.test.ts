import { describe, expect, it } from 'vitest';

import { approvalPrompt } from '../agent/lib/approval-prompt';

const IN_A_MONTH = new Date(Date.now() + 30 * 864e5).toISOString();

describe('ce que voit la personne qui approuve est ce qui partira', () => {
  it('montre le destinataire, la date en toutes lettres avec son décalage, et le corps', () => {
    const text = approvalPrompt({
      input: {
        candidateEmail: 'marie.test@exemple.com',
        startsAt: IN_A_MONTH,
        position: 'designer',
      },
    });
    expect(text).toContain('marie.test@exemple.com');
    expect(text).toMatch(/\d{4} à \d{2}:\d{2} \(UTC[+-]\d{2}:\d{2}\)/);
    expect(text).toContain('designer');
    expect(text).toContain('Objet :');
  });

  it('annonce un refus quand la date est illisible', () => {
    const text = approvalPrompt({
      input: { candidateEmail: 'marie.test@exemple.com', startsAt: 'pas une date' },
    });
    expect(text).toContain('date non valide');
  });
});
