import { describe, expect, it } from 'vitest';

import { parseInterviewSchedule } from '../../../vendor/src/features/recruitment/domain/value-objects/interview-schedule';
import { checkInterviewLocation } from '../../../vendor/src/features/recruitment/domain/services/interview-email';

const NOW = new Date('2026-11-20T10:00:00Z');

describe('le domaine Mastra est importé, pas recopié', () => {
  it('refuse une date passée', () => {
    expect(parseInterviewSchedule('2026-11-19T10:00:00Z', NOW)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
  });

  it('accepte un lien Zoom et refuse un domaine inconnu', () => {
    expect(checkInterviewLocation('https://zoom.us/j/1').ok).toBe(true);
    expect(checkInterviewLocation('https://evil.example/meet').ok).toBe(false);
  });
});
