import { describe, it, expect } from 'vitest';
import { isReminderDue } from '../../../src/features/recruitment/domain/services/reminder-due';
import type { SentInterview } from '../../../src/features/recruitment/domain/ports/sent-interview.repository';

const NOW = new Date('2026-09-14T06:00:00.000Z');
const base: SentInterview = {
  to: 'jean@x.com',
  startsAt: new Date('2026-09-15T09:00:00.000Z'),
  sentAt: new Date('2026-09-10T08:00:00.000Z'),
  reminderWanted: true,
};

describe('isReminderDue', () => {
  it('est dû le matin de la veille', () => {
    expect(isReminderDue(base, NOW)).toBe(true);
  });

  it('n’est pas dû deux jours avant', () => {
    expect(isReminderDue({ ...base, startsAt: new Date('2026-09-16T09:00:00.000Z') }, NOW)).toBe(
      false,
    );
  });

  it('n’est pas dû sans demande, ou déjà envoyé', () => {
    expect(isReminderDue({ ...base, reminderWanted: false }, NOW)).toBe(false);
    expect(isReminderDue({ ...base, reminderWanted: undefined }, NOW)).toBe(false);
    expect(isReminderDue({ ...base, remindedAt: NOW }, NOW)).toBe(false);
  });

  it('rattrape le jour même une invitation tardive, si l’entretien est dans 2 h ou plus', () => {
    const late = { ...base, startsAt: new Date('2026-09-14T09:00:00.000Z') };
    expect(isReminderDue(late, NOW)).toBe(true);
    expect(isReminderDue({ ...late, startsAt: new Date('2026-09-14T07:00:00.000Z') }, NOW)).toBe(
      false,
    );
  });

  it('attend 12 h après l’invitation pour ne pas la doubler', () => {
    expect(isReminderDue({ ...base, sentAt: new Date('2026-09-14T02:00:00.000Z') }, NOW)).toBe(
      false,
    );
  });

  it('n’est pas dû pour un entretien déjà commencé', () => {
    expect(isReminderDue({ ...base, startsAt: new Date('2026-09-14T05:00:00.000Z') }, NOW)).toBe(
      false,
    );
  });
});
