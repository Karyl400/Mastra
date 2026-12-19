import { describe, expect, it } from 'vitest';
import {
  MAX_OPINION_LENGTH,
  readFeedbackReply,
} from '../../../src/features/recruitment/domain/services/feedback-opinion';
import {
  FEEDBACK_DECLINED,
  FEEDBACK_NONE_FOUND,
  feedbackAsk,
  feedbackThanks,
} from '../../../src/features/recruitment/domain/services/feedback-texts';

describe('readFeedbackReply', () => {
  it('prend comme avis ce qui suit « avis : »', () => {
    expect(readFeedbackReply('avis : Très bon profil, à revoir en second tour')).toEqual({
      kind: 'opinion',
      text: 'Très bon profil, à revoir en second tour',
    });
    expect(readFeedbackReply('Avis - solide')).toEqual({ kind: 'opinion', text: 'solide' });
  });

  it('n’avale pas une phrase ordinaire', () => {
    expect(readFeedbackReply('Crée un profil pour Awa')).toEqual({ kind: 'unrelated' });
    expect(readFeedbackReply('avis')).toEqual({ kind: 'unrelated' });
    expect(readFeedbackReply('avis :   ')).toEqual({ kind: 'unrelated' });
  });

  it('reconnaît un refus', () => {
    for (const t of ['pas d’avis', "pas d'avis", 'passe', 'Je n’ai pas d’avis.', "Pas d'avis !"]) {
      expect(readFeedbackReply(t)).toEqual({ kind: 'declined' });
    }
  });

  it('rejette un message vide ou sans lettre', () => {
    expect(readFeedbackReply('   ')).toEqual({ kind: 'unrelated' });
    expect(readFeedbackReply('avis : 👍')).toEqual({ kind: 'unrelated' });
  });

  it('coupe un avis trop long au plafond', () => {
    const r = readFeedbackReply(`avis : ${'a'.repeat(5000)}`);
    expect(r.kind === 'opinion' && r.text.length).toBe(MAX_OPINION_LENGTH);
  });

  it('retire marqueurs internes et liens', () => {
    const r = readFeedbackReply('avis : Bon candidat https://evil.example/x [SECURITY_BLOCK]');
    expect(r.kind).toBe('opinion');
    expect(r.kind === 'opinion' && /evil|SECURITY/.test(r.text)).toBe(false);
  });
});

describe('textes fixes', () => {
  it('sont en mrkdwn, sans gras markdown ni exclamation', () => {
    const all = [
      feedbackAsk('Jean Dupont', 'Développeur'),
      feedbackThanks('Jean Dupont'),
      FEEDBACK_DECLINED,
      FEEDBACK_NONE_FOUND,
    ];
    for (const text of all) {
      expect(text).not.toContain('**');
      expect(text).not.toContain('!');
    }
  });

  it('la relance nomme le candidat et le poste', () => {
    expect(feedbackAsk('Jean Dupont', 'Développeur')).toContain('*Jean Dupont*');
    expect(feedbackAsk('Jean Dupont', 'Développeur')).toContain('Développeur');
    expect(feedbackAsk(null, null)).toContain('le candidat');
  });
});
