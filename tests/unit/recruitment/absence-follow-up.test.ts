import { describe, expect, it, vi } from 'vitest';
import { confirmAbsenceFollowUp } from '../../../src/features/recruitment/application/services/absence/confirm-absence-follow-up';
import { prepareAbsenceFollowUp } from '../../../src/features/recruitment/application/services/absence/prepare-absence-follow-up';
import { captureInterviewFeedback } from '../../../src/features/recruitment/application/services/feedback/capture-interview-feedback';
import { readFeedbackReply } from '../../../src/features/recruitment/domain/services/feedback-opinion';
import { feedbackIdOf } from '../../../src/features/recruitment/domain/services/feedback-id';
import { InMemoryInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback.repository';
import { InMemoryInterviewLedger } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-ledger';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';

const NOW = new Date('2026-09-16T08:00:00.000Z');
const STARTS = new Date('2026-09-15T13:00:00.000Z');
const TO = 'jean@exemple.com';

async function setup() {
  const ledger = new InMemoryInterviewLedger();
  await ledger.record({
    to: TO,
    candidateName: 'Jean DUPONT',
    startsAt: STARTS,
    position: 'Backend Developer',
    sentAt: NOW,
    requesterUserId: 'U1',
  });
  const feedback = new InMemoryInterviewFeedbackRepository();
  await feedback.claim({
    id: feedbackIdOf(TO, STARTS),
    requesterUserId: 'U1',
    candidateName: 'Jean DUPONT',
    position: 'Backend Developer',
    startsAt: STARTS,
    askedAt: NOW,
  });
  const pending = new InMemoryPendingInterviewEmailRepository();
  const deps = {
    interviews: ledger,
    pending,
    requesterEmail: async () => 'rh@kisso.com',
    now: () => NOW,
  };
  return { feedback, pending, deps };
}

describe('lecture de « candidat absent »', () => {
  it('reconnaît les formulations courantes', () => {
    for (const t of [
      'absent',
      'Il est absent',
      'il n’est pas venu',
      "elle n'est pas venue",
      'no show',
      'Le candidat ne s’est pas présenté.',
    ]) {
      expect(readFeedbackReply(t)).toEqual({ kind: 'absent' });
    }
  });

  it('ne confond pas avec un avis ou une phrase ordinaire', () => {
    expect(readFeedbackReply('avis : absent de la réunion mais bon profil').kind).toBe('opinion');
    expect(readFeedbackReply('Crée un profil pour Awa').kind).toBe('unrelated');
  });
});

describe('absence d’un candidat', () => {
  it('note l’absence comme motif et propose un email', async () => {
    const { feedback, pending, deps } = await setup();
    const captured = await captureInterviewFeedback(
      { feedback, now: () => NOW },
      { userId: 'U1', text: 'il n’est pas venu' },
    );
    expect(captured.handled).toBe(true);
    expect(captured.absentOf?.candidateName).toBe('Jean DUPONT');
    const text = await prepareAbsenceFollowUp(deps, {
      asked: captured.absentOf!,
      conversationId: 'D1',
      userId: 'U1',
    });
    expect(text).toContain('Cet envoi est définitif');
    expect(text).toContain('rh@kisso.com');
    expect((await pending.find('D1'))?.kind).toBe('followup');
  });

  it('ne propose rien si l’entretien n’est plus retrouvé', async () => {
    const { deps } = await setup();
    const asked = {
      id: 'x',
      requesterUserId: 'U1',
      candidateName: null,
      position: null,
      startsAt: STARTS,
      askedAt: NOW,
      status: 'asked' as const,
      opinion: null,
      answeredAt: null,
    };
    expect(
      await prepareAbsenceFollowUp(deps, { asked, conversationId: 'D1', userId: 'U1' }),
    ).toBeNull();
  });

  it('« oui » envoie une seule fois, un autre répondeur est refusé', async () => {
    const { feedback, pending, deps } = await setup();
    const { absentOf } = await captureInterviewFeedback(
      { feedback, now: () => NOW },
      { userId: 'U1', text: 'absent' },
    );
    await prepareAbsenceFollowUp(deps, { asked: absentOf!, conversationId: 'D1', userId: 'U1' });
    const sendEmail = vi.fn(async (..._args: unknown[]) => undefined);
    const p = (await pending.find('D1'))!;
    expect(
      (await confirmAbsenceFollowUp({ pending, sendEmail, now: () => NOW }, p, 'U2')).kind,
    ).toBe('not_yours');
    expect(
      (await confirmAbsenceFollowUp({ pending, sendEmail, now: () => NOW }, p, 'U1')).kind,
    ).toBe('sent');
    expect(
      (await confirmAbsenceFollowUp({ pending, sendEmail, now: () => NOW }, p, 'U1')).kind,
    ).toBe('already_settled');
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]).toBe(TO);
  });

  it('un échec d’envoi garde la préparation', async () => {
    const { feedback, pending, deps } = await setup();
    const { absentOf } = await captureInterviewFeedback(
      { feedback, now: () => NOW },
      { userId: 'U1', text: 'absent' },
    );
    await prepareAbsenceFollowUp(deps, { asked: absentOf!, conversationId: 'D1', userId: 'U1' });
    const p = (await pending.find('D1'))!;
    const sendEmail = vi.fn(async () => {
      throw new Error('smtp');
    });
    expect(
      (await confirmAbsenceFollowUp({ pending, sendEmail, now: () => NOW }, p, 'U1')).kind,
    ).toBe('failed');
    expect(await pending.find('D1')).not.toBeNull();
  });
});
