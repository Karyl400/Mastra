import { describe, it, expect } from 'vitest';
import { KnowledgeIngestionService } from '../../../src/features/knowledge/application/services/knowledge-ingestion.service';
import { InMemoryMessageArchiveRepository } from '../../../src/features/knowledge/infrastructure/repositories/in-memory-message-archive.repository';
import { settlesInterviewFeedback } from '../../../src/features/notification/infrastructure/handlers/turn/feedback-mirror';
import { InMemoryInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback.repository';
import { InMemoryInterviewFeedbackArchive } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback-archive';
import type { SlackHandlerInternals } from '../../../src/features/notification/infrastructure/handlers/handler-internals';

const message = (channelId: string, text: string) => ({
  id: `${channelId}:1`,
  channelId,
  slackUserId: 'U1',
  text,
  threadTs: null,
  postedAt: 1,
});

describe('l’avis sur un entretien n’entre pas dans l’archive', () => {
  it('n’archive pas « avis : … » en message privé', async () => {
    const archive = new InMemoryMessageArchiveRepository();
    const service = new KnowledgeIngestionService({ archive });
    await service.ingest(message('D0DM', 'avis : très solide'));
    expect(archive.size).toBe(0);
  });

  it('archive le même texte dans un canal, et un message privé ordinaire', async () => {
    const archive = new InMemoryMessageArchiveRepository();
    const service = new KnowledgeIngestionService({ archive });
    await service.ingest(message('C0CH', 'avis : on passe en prod jeudi'));
    await service.ingest({ ...message('D0DM', 'bonjour'), id: 'D0DM:2' });
    expect(archive.size).toBe(2);
  });
});

describe('miroir du budget : la réponse à une relance d’avis ne coûte rien', () => {
  async function selfWith() {
    const feedback = new InMemoryInterviewFeedbackRepository();
    const archive = new InMemoryInterviewFeedbackArchive(feedback.rows);
    await feedback.claim({
      id: 'a',
      requesterUserId: 'U1',
      candidateName: 'Jean',
      position: null,
      startsAt: new Date('2026-09-15T13:00:00.000Z'),
      askedAt: new Date(),
    });
    const repo = Object.assign(
      {},
      {
        claim: feedback.claim.bind(feedback),
        findAskedFor: feedback.findAskedFor.bind(feedback),
        answer: feedback.answer.bind(feedback),
        findByCandidateName: archive.findByCandidateName.bind(archive),
      },
    );
    return { pendingEmailRepo: repo } as unknown as SlackHandlerInternals;
  }

  it('reconnaît une réponse attendue, une consultation, et laisse passer le reste', async () => {
    const self = await selfWith();
    const dm = (user: string, text: string) => ({ channel: 'D0DM', user, text });
    expect(await settlesInterviewFeedback(self, dm('U1', 'avis : solide'))).toBe(true);
    expect(await settlesInterviewFeedback(self, dm('U1', 'avis sur Jean'))).toBe(true);
    expect(await settlesInterviewFeedback(self, dm('U2', 'avis : solide'))).toBe(false);
    expect(await settlesInterviewFeedback(self, dm('U1', 'Crée un profil'))).toBe(false);
    expect(
      await settlesInterviewFeedback(self, { channel: 'C0CH', user: 'U1', text: 'avis : x' }),
    ).toBe(false);
  });
});
