import { describe, it, expect } from 'vitest';
import { buildReminderEmail } from '../../../src/features/recruitment/domain/services/reminder-email';
import { parseInterviewSchedule } from '../../../src/features/recruitment/domain/value-objects/interview-schedule';

const parsed = parseInterviewSchedule(
  '2026-09-15T14:00:00+01:00',
  new Date('2026-09-10T08:00:00Z'),
);
if (!parsed.ok) {
  throw new Error('date de test invalide');
}
const schedule = parsed.schedule;

describe('buildReminderEmail', () => {
  it('dit clairement que c’est un rappel, avec date, poste et lieu', () => {
    const email = buildReminderEmail({
      candidateName: 'Jean DUPONT',
      schedule,
      position: 'Backend Developer',
      location: 'Cotonou, bureau 3',
      replyTo: 'nazer@kissohq.com',
    });
    expect(email.subject).toMatch(/^Rappel — entretien Kisso Industries/);
    expect(email.body).toContain('Bonjour Jean DUPONT,');
    expect(email.body).toContain('rappel');
    expect(email.body).toContain(schedule.humanReadable);
    expect(email.body).toContain('Backend Developer');
    expect(email.body).toContain('Lieu : Cotonou, bureau 3');
    expect(email.body).toContain('nazer@kissohq.com');
  });

  it('n’emploie jamais le mot « annul »', () => {
    const email = buildReminderEmail({ schedule, replyTo: 'a@b.com' });
    expect(`${email.subject}\n${email.body}`.toLowerCase()).not.toContain('annul');
  });

  it('fait disparaître chaque phrase dont la donnée manque', () => {
    const email = buildReminderEmail({ schedule });
    expect(email.body).toMatch(/^Bonjour,/);
    expect(email.body).not.toContain('Lieu');
    expect(email.body).not.toContain('N/A');
    expect(email.body).not.toContain('écrire à');
  });
});
