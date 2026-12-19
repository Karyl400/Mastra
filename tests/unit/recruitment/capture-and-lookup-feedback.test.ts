import { describe, it, expect } from 'vitest';
import { captureInterviewFeedback } from '../../../src/features/recruitment/application/services/feedback/capture-interview-feedback';
import { lookupInterviewFeedback } from '../../../src/features/recruitment/application/services/feedback/lookup-interview-feedback';
import { parseFeedbackLookup } from '../../../src/features/recruitment/domain/services/feedback-lookup-request';
import { FEEDBACK_NONE_FOUND } from '../../../src/features/recruitment/domain/services/feedback-texts';
import { InMemoryInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback.repository';
import { InMemoryInterviewFeedbackArchive } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback-archive';

const NOW = new Date('2026-09-16T08:00:00.000Z');

async function setup() {
  const feedback = new InMemoryInterviewFeedbackRepository();
  await feedback.claim({
    id: 'a',
    requesterUserId: 'U1',
    candidateName: 'Jean DUPONT',
    position: 'Backend Developer',
    startsAt: new Date('2026-09-15T13:00:00.000Z'),
    askedAt: NOW,
  });
  return { feedback, archive: new InMemoryInterviewFeedbackArchive(feedback.rows) };
}

describe('captureInterviewFeedback', () => {
  it('enregistre un avis précédé de « avis : » et nomme le candidat', async () => {
    const { feedback } = await setup();
    const out = await captureInterviewFeedback(
      { feedback, now: () => NOW },
      { userId: 'U1', text: 'avis : solide, à revoir' },
    );
    expect(out.handled).toBe(true);
    expect(out.reply).toContain('*Jean DUPONT*');
    expect(await feedback.findAskedFor('U1')).toBeNull();
  });

  it('enregistre un refus sans rien noter', async () => {
    const { feedback } = await setup();
    const out = await captureInterviewFeedback(
      { feedback, now: () => NOW },
      { userId: 'U1', text: 'pas d’avis' },
    );
    expect(out.handled).toBe(true);
    expect(feedback.rows.get('a')?.opinion).toBeNull();
  });

  it('laisse passer une phrase ordinaire, un autre utilisateur, ou une seconde réponse', async () => {
    const { feedback } = await setup();
    const deps = { feedback, now: () => NOW };
    expect(
      (await captureInterviewFeedback(deps, { userId: 'U1', text: 'Crée un profil pour Awa' }))
        .handled,
    ).toBe(false);
    expect((await captureInterviewFeedback(deps, { userId: 'U2', text: 'avis : x' })).handled).toBe(
      false,
    );
    await captureInterviewFeedback(deps, { userId: 'U1', text: 'avis : x' });
    expect((await captureInterviewFeedback(deps, { userId: 'U1', text: 'avis : y' })).handled).toBe(
      false,
    );
  });
});

describe('parseFeedbackLookup', () => {
  it('reconnaît les formes courantes', () => {
    expect(parseFeedbackLookup('avis sur Jean Dupont')).toBe('jean dupont');
    expect(parseFeedbackLookup('Donne-moi les avis sur Éloïse ?')).toBe('eloise');
    expect(parseFeedbackLookup('avis : très bien')).toBeNull();
    expect(parseFeedbackLookup('quel est ton avis sur la météo')).toBeNull();
  });
});

describe('lookupInterviewFeedback', () => {
  it('montre l’avis à son auteur et au manager, rien aux autres', async () => {
    const { feedback, archive } = await setup();
    await captureInterviewFeedback(
      { feedback, now: () => NOW },
      { userId: 'U1', text: 'avis : solide' },
    );
    const ask = (userId: string, seesEveryone: boolean) =>
      lookupInterviewFeedback({ archive }, { name: 'jean', userId, seesEveryone });
    expect(await ask('U1', false)).toContain('solide');
    expect(await ask('U9', true)).toContain('solide');
    expect(await ask('U2', false)).toBe(FEEDBACK_NONE_FOUND);
  });

  it('rend le même texte pour un nom inconnu et pour un avis caché', async () => {
    const { archive } = await setup();
    expect(
      await lookupInterviewFeedback(
        { archive },
        { name: 'zzz', userId: 'U2', seesEveryone: false },
      ),
    ).toBe(FEEDBACK_NONE_FOUND);
  });
});
