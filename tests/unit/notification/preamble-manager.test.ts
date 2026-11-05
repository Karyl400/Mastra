import { describe, it, expect } from 'vitest';

import { buildContextPreamble } from '../../../src/features/notification/domain/services/context-preamble';
import { ESCALATION_CONTACT } from '../../../src/shared/escalation';

describe('le modèle sait qui est le manager — trouvé par le holdout (ho-02)', () => {
  it('le préambule nomme le manager, seul, avec son nom complet', () => {
    const preamble = buildContextPreamble({ slackUserId: 'U1', displayName: 'Awa' });
    expect(preamble).toContain('Nazer AMINOU');
    expect(preamble).toContain(ESCALATION_CONTACT);
    expect(preamble).toMatch(/seul/);
  });

  it('la ligne reste courte : elle est repayée à chaque étape de chaque message', () => {
    const line = buildContextPreamble({ slackUserId: 'U1' })
      .split('\n')
      .find((l) => l.includes('AMINOU'));
    expect(line).toBeDefined();
    expect(line!.length / 3.5).toBeLessThan(35);
  });
});
