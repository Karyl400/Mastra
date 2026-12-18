import { describe, it, expect } from 'vitest';

import { parseInterviewSchedule } from '../../../src/features/recruitment/domain/value-objects/interview-schedule';

const NOW = new Date('2026-08-14T10:00:00.000Z');

describe('parseInterviewSchedule — dates tolérantes', () => {
  it('garde le format ISO avec décalage tel quel', () => {
    const out = parseInterviewSchedule('2026-08-20T14:00:00+01:00', NOW);
    expect(out.ok && out.schedule.at.toISOString()).toBe('2026-08-20T13:00:00.000Z');
  });

  it('garde le format ISO en UTC, celui que la préparation enregistrée rejoue', () => {
    const out = parseInterviewSchedule('2026-08-20T13:00:00.000Z', NOW);
    expect(out.ok && out.schedule.at.toISOString()).toBe('2026-08-20T13:00:00.000Z');
  });

  it('accepte une date locale sans fuseau et applique celui de l’entreprise', () => {
    const out = parseInterviewSchedule('2026-09-15T14:00', NOW);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.schedule.at.toISOString()).toBe('2026-09-15T13:00:00.000Z');
      expect(out.schedule.humanReadable).toContain('15 septembre 2026');
      expect(out.schedule.humanReadable).toContain('14:00');
      expect(out.schedule.humanReadable).toContain('UTC+01:00');
    }
  });

  it('accepte une date sans année', () => {
    const out = parseInterviewSchedule('09-15T14:00', NOW);
    expect(out.ok && out.schedule.at.toISOString()).toBe('2026-09-15T13:00:00.000Z');
  });

  it('refuse toujours le passé, avec ou sans année', () => {
    expect(parseInterviewSchedule('2026-08-01T10:00', NOW)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
    expect(parseInterviewSchedule('08-12T10:00', NOW)).toEqual({
      ok: false,
      reason: 'date_in_past',
    });
  });

  it('refuse toujours au-delà d’un an', () => {
    expect(parseInterviewSchedule('2028-01-01T10:00', NOW)).toEqual({
      ok: false,
      reason: 'date_too_far',
    });
  });

  it('refuse le texte libre et les jours inexistants', () => {
    expect(parseInterviewSchedule('jeudi prochain', NOW)).toEqual({
      ok: false,
      reason: 'invalid_date',
    });
    expect(parseInterviewSchedule('2026-02-30T10:00', NOW)).toEqual({
      ok: false,
      reason: 'invalid_date',
    });
  });
});
