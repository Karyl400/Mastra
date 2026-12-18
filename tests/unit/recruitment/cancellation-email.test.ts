import { describe, it, expect } from 'vitest';
import { buildCancellationEmail } from '../../../src/features/recruitment/domain/services/cancellation-email';
import { parseInterviewSchedule } from '../../../src/features/recruitment/domain/value-objects/interview-schedule';

const NOW = new Date('2026-08-01T08:00:00.000Z');
const parsed = parseInterviewSchedule('2026-09-15T14:00', NOW);
if (!parsed.ok) throw new Error('date de test invalide');

describe('buildCancellationEmail', () => {
  it('nomme le candidat, la date et la société dans un gabarit fixe', () => {
    const email = buildCancellationEmail({
      candidateName: 'Jean DUPONT',
      schedule: parsed.schedule,
    });
    expect(email.subject).toContain('Annulation');
    expect(email.subject).toContain('Kisso Industries');
    expect(email.body).toContain('Bonjour Jean DUPONT,');
    expect(email.body).toContain(parsed.schedule.humanReadable);
    expect(email.body).toContain('annulé');
  });

  it('se passe du nom et du contact sans laisser de trou', () => {
    const email = buildCancellationEmail({ schedule: parsed.schedule });
    expect(email.body.startsWith('Bonjour,')).toBe(true);
    expect(email.body).not.toMatch(/undefined|null|N\/A/);
  });

  it('indique le contact du demandeur seulement s’il est connu', () => {
    const avec = buildCancellationEmail({ schedule: parsed.schedule, replyTo: 'karyl@kisso.com' });
    const sans = buildCancellationEmail({ schedule: parsed.schedule });
    expect(avec.body).toContain('karyl@kisso.com');
    expect(sans.body).not.toContain('@');
  });
});
