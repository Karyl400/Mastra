import { describe, it, expect, vi } from 'vitest';
import { RequestContext } from '@mastra/core/request-context';

import { makeCancelCandidateInterview } from '../../../src/features/recruitment/application/tools/cancel-candidate-interview';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import { InMemorySentInterviewRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-sent-interview.repository';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import { settledAnswer } from '../../../src/features/notification/infrastructure/handlers/turn/confirmation-line';
import { CONFIRMATION_POSTED_LINE } from '../../../src/shared/interview/confirmation-posted';
import {
  SLACK_CHANNEL_KEY,
  SLACK_USER_ID_KEY,
  SLACK_ACCESS_LEVEL_KEY,
} from '../../../src/shared/slack-request-context';

const NOW = new Date('2026-08-14T10:00:00.000Z');

function requestContext() {
  const rc = new RequestContext();
  rc.set(SLACK_CHANNEL_KEY, 'D0KARYL');
  rc.set(SLACK_USER_ID_KEY, 'U0KARYL');
  rc.set(SLACK_ACCESS_LEVEL_KEY, 'full');
  return rc;
}

describe('la phrase qui suit la question de confirmation', () => {
  it('remplace la réponse improvisée du modèle quand l’outil a posé la question', async () => {
    const sent = new InMemorySentInterviewRepository();
    await sent.record({
      to: 'jean@exemple.com',
      candidateName: 'Jean DUPONT',
      startsAt: new Date('2026-08-20T13:00:00.000Z'),
      sentAt: NOW,
    });
    const tool = toMastraTool(
      makeCancelCandidateInterview({
        chat: { sendText: vi.fn().mockResolvedValue({ ts: '1' }) },
        sent,
        pending: new InMemoryPendingInterviewEmailRepository(),
        now: () => NOW,
      }),
    );
    const rc = requestContext();

    await tool.execute!(
      { candidateEmail: 'jean@exemple.com' } as never,
      {
        requestContext: rc,
      } as never,
    );

    expect(settledAnswer(rc, 'Tu confirmes l’envoi de l’invitation ?')).toBe(
      CONFIRMATION_POSTED_LINE,
    );
  });

  it('laisse la réponse du modèle telle quelle quand aucune question n’a été posée', () => {
    const rc = requestContext();
    expect(settledAnswer(rc, 'Quel est l’objet ?')).toBe('Quel est l’objet ?');
  });

  it('la phrase renvoie vers le message affiché dessous, sans répéter l’email', () => {
    expect(CONFIRMATION_POSTED_LINE).toMatch(/en dessous/);
    expect(CONFIRMATION_POSTED_LINE).toMatch(/oui.*non/);
    expect(CONFIRMATION_POSTED_LINE).not.toMatch(/envoy[ée]/i);
  });
});
