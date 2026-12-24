import { describe, expect, it } from 'vitest';

import { buildAbsenceEmail } from '../../../src/features/recruitment/domain/services/absence/absence-email';
import { buildCancellationEmail } from '../../../src/features/recruitment/domain/services/cancellation-email';
import { parseFeedbackLookup } from '../../../src/features/recruitment/domain/services/feedback-lookup-request';
import {
  FEEDBACK_RETENTION_PHRASE,
  feedbackThanks,
} from '../../../src/features/recruitment/domain/services/feedback-texts';
import { buildInterviewEmail } from '../../../src/features/recruitment/domain/services/interview-email';
import { buildReminderEmail } from '../../../src/features/recruitment/domain/services/reminder-email';
import { assertNoReadTools } from '../../../src/features/recruitment/domain/services/read-tool-quarantine';
import { buildRescheduleEmail } from '../../../src/features/recruitment/domain/services/reschedule-email';
import { parseInterviewSchedule } from '../../../src/features/recruitment/domain/value-objects/interview-schedule';

const NOW = new Date('2026-09-10T08:00:00Z');

function schedule(iso: string) {
  const parsed = parseInterviewSchedule(iso, NOW);
  if (!parsed.ok) {
    throw new Error('date de test invalide');
  }
  return parsed.schedule;
}

const first = schedule('2026-09-15T14:00:00+01:00');
const second = schedule('2026-09-16T10:00:00+01:00');

describe('sujets des emails aux candidats', () => {
  it('ne contiennent aucun tiret cadratin', () => {
    const subjects = [
      buildInterviewEmail({ candidateName: 'Jean', schedule: first }).subject,
      buildReminderEmail({ candidateName: 'Jean', schedule: first }).subject,
      buildCancellationEmail({ candidateName: 'Jean', schedule: first }).subject,
      buildRescheduleEmail({ candidateName: 'Jean', previous: first, next: second }).subject,
      buildAbsenceEmail({ candidateName: 'Jean', missedDayLabel: 'mardi 15 septembre' }).subject,
    ];
    for (const subject of subjects) {
      expect(subject).not.toContain('—');
    }
  });
});

describe('buildRescheduleEmail', () => {
  it('cite l’ancienne et la nouvelle date, le lieu et l’adresse de réponse', () => {
    const email = buildRescheduleEmail({
      candidateName: 'Jean',
      previous: first,
      next: second,
      location: 'Cotonou',
      replyTo: 'nazer@kissohq.com',
    });
    expect(email.subject).toContain(second.shortLabel);
    expect(email.body).toContain(first.humanReadable);
    expect(email.body).toContain(second.humanReadable);
    expect(email.body).toContain('Lieu : Cotonou');
    expect(email.body).toContain('nazer@kissohq.com');
  });

  it('omet le lieu et la demande de confirmation quand ils manquent', () => {
    const email = buildRescheduleEmail({ previous: first, next: second });
    expect(email.body.startsWith('Bonjour,')).toBe(true);
    expect(email.body).not.toContain('Lieu :');
    expect(email.body).not.toContain('confirmer votre présence');
  });
});

describe('buildAbsenceEmail', () => {
  it('propose de reprogrammer, vers l’adresse donnée', () => {
    const email = buildAbsenceEmail({
      candidateName: 'Jean',
      missedDayLabel: 'mardi 15 septembre',
      replyTo: 'nazer@kissohq.com',
    });
    expect(email.subject).toContain('mardi 15 septembre');
    expect(email.body).toContain('mardi 15 septembre');
    expect(email.body).toContain('écrivez-nous à nazer@kissohq.com');
  });

  it('sans adresse, demande de répondre au message', () => {
    const email = buildAbsenceEmail({ missedDayLabel: 'mardi 15 septembre' });
    expect(email.body).toContain('répondez à ce message');
  });
});

describe('assertNoReadTools', () => {
  it('accepte des outils qui écrivent', () => {
    expect(() => assertNoReadTools(['scheduleCandidateInterview'])).not.toThrow();
  });

  it('refuse un outil de lecture connu et nomme le coupable', () => {
    expect(() => assertNoReadTools(['scheduleCandidateInterview', 'searchKnowledge'])).toThrow(
      /searchKnowledge/,
    );
  });

  it('refuse un outil inconnu (échec fermé)', () => {
    expect(() => assertNoReadTools(['outilInconnu'])).toThrow(/outilInconnu/);
  });
});

describe('durée de conservation des avis', () => {
  it('est dérivée de la constante réelle, pas écrite en dur', () => {
    expect(FEEDBACK_RETENTION_PHRASE).toBe('6 mois');
    expect(feedbackThanks('Jean')).toContain(FEEDBACK_RETENTION_PHRASE);
  });
});

describe('parseFeedbackLookup : « l’avis sur X »', () => {
  it('reconnaît l’article élidé', () => {
    expect(parseFeedbackLookup('donne-moi l’avis sur Jean Dupont')).toBe('jean dupont');
    expect(parseFeedbackLookup("l'avis sur Éloïse")).toBe('eloise');
  });
});
