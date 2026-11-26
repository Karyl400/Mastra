import { describe, expect, it } from 'vitest';

import { decideInterviewCall } from '../agent/lib/approval-policy';
import { REFUSALS } from '../agent/lib/refusals';

const NOW = new Date('2026-11-20T10:00:00Z');
const VALID = { candidateEmail: 'marie.test@exemple.com', startsAt: '2026-11-26T15:00:00+01:00' };

describe("politique d'approbation : refuser avant la pause, sinon demander", () => {
  it('refuse un demandeur qui n’est pas manager', () => {
    expect(decideInterviewCall(VALID, 'proto-employee', NOW)).toEqual({
      type: 'denied',
      reason: REFUSALS.forbidden,
    });
  });

  it('refuse un appel incomplet', () => {
    expect(decideInterviewCall({ candidateEmail: 'a@b.co' }, 'proto-manager', NOW)).toEqual({
      type: 'denied',
      reason: REFUSALS.incomplete,
    });
  });

  it('refuse une date passée et une date à plus d’un an', () => {
    expect(
      decideInterviewCall({ ...VALID, startsAt: '2026-11-19T10:00:00Z' }, 'proto-manager', NOW),
    ).toEqual({ type: 'denied', reason: REFUSALS.date_in_past });
    expect(
      decideInterviewCall({ ...VALID, startsAt: '2028-01-10T10:00:00Z' }, 'proto-manager', NOW),
    ).toEqual({ type: 'denied', reason: REFUSALS.date_too_far });
  });

  it('refuse un lien hors liste blanche', () => {
    expect(
      decideInterviewCall(
        { ...VALID, location: 'https://evil.example/meet' },
        'proto-manager',
        NOW,
      ),
    ).toEqual({ type: 'denied', reason: REFUSALS.link_domain_not_allowed });
  });

  it('demande l’accord du demandeur pour un appel valide', () => {
    expect(
      decideInterviewCall({ ...VALID, location: 'https://zoom.us/j/1' }, 'proto-manager', NOW),
    ).toBe('user-approval');
  });
});
