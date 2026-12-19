import { describe, it, expect, vi } from 'vitest';
import type { Mastra } from '@mastra/core';

import {
  type SlackEventsHandlerOptions,
  type SlackMessageEvent,
} from '../../../src/features/notification/infrastructure/handlers/slack-events.handler';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import { InMemoryInterviewFeedbackRepository } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback.repository';
import { InMemoryInterviewFeedbackArchive } from '../../../src/features/recruitment/infrastructure/repositories/feedback/in-memory-interview-feedback-archive';
import { makeDirectoryDouble, makeSlackHandler } from '../../helpers/slack-handler';

const HUMAN = 'U0BJBDGTJUD';
const DM = 'D0MOCKDM01';

async function setup() {
  const feedback = new InMemoryInterviewFeedbackRepository();
  const archive = new InMemoryInterviewFeedbackArchive(feedback.rows);
  await feedback.claim({
    id: 'a',
    requesterUserId: HUMAN,
    candidateName: 'Jean DUPONT',
    position: 'Backend Developer',
    startsAt: new Date('2026-09-15T13:00:00.000Z'),
    askedAt: new Date(),
  });
  const records = Object.assign(new InMemoryPendingInterviewEmailRepository(), {
    claim: feedback.claim.bind(feedback),
    release: feedback.release.bind(feedback),
    findAskedFor: feedback.findAskedFor.bind(feedback),
    answer: feedback.answer.bind(feedback),
    findByCandidateName: archive.findByCandidateName.bind(archive),
    pruneInterviewsBefore: archive.pruneInterviewsBefore.bind(archive),
  });
  const conversationRepository = {
    append: vi.fn(async (turn: unknown) => turn),
    findRecentTurns: vi.fn(async () => []),
    pruneOlderThan: vi.fn(async () => 0),
    forget: vi.fn(async () => 0),
  };
  const { handler, slack } = makeSlackHandler({
    mastra: {
      getAgent: vi.fn(() => {
        throw new Error('Le modèle ne doit JAMAIS être appelé sur ce chemin');
      }),
    } as unknown as Mastra,
    conversationRepository:
      conversationRepository as unknown as SlackEventsHandlerOptions['conversationRepository'],
    directoryRepository: makeDirectoryDouble({
      slackUserId: HUMAN,
      realName: 'Karyl SOUMAILA',
      displayName: 'Karyl SOUMAILA',
      firstName: 'Karyl',
      lastName: 'SOUMAILA',
      email: 'karyl@kisso.com',
      employeeId: null,
    }),
    pendingEmailRepository: records,
    sendEmail: vi.fn(async () => ({ ok: true })),
  });
  return { handler, slack, feedback, conversationRepository };
}

function dm(text: string, ts: string): SlackMessageEvent {
  return { type: 'message', user: HUMAN, text, channel: DM, channel_type: 'im', ts };
}

const posted = (slack: { chat: { postMessage: { mock: { calls: unknown[][] } } } }) =>
  slack.chat.postMessage.mock.calls.map((c) => String((c[0] as { text?: string })?.text ?? ''));

describe('avis après entretien — dans le message privé', () => {
  it('enregistre « avis : … », répond par un texte fixe, et ne garde l’avis nulle part ailleurs', async () => {
    const { handler, slack, feedback, conversationRepository } = await setup();
    await handler.handleMessage(
      dm('avis : très solide, à revoir en second tour', '1700000000.000300'),
    );

    expect(posted(slack).join('\n')).toContain('*Jean DUPONT*');
    expect(feedback.rows.get('a')?.opinion).toBe('très solide, à revoir en second tour');
    expect(conversationRepository.append).not.toHaveBeenCalled();
  });

  it('une phrase ordinaire ne devient pas un avis', async () => {
    const { handler, slack, feedback } = await setup();
    await handler.handleMessage(dm('Crée un profil pour Awa', '1700000000.000301'));
    expect(feedback.rows.get('a')?.status).toBe('asked');
    expect(posted(slack).join('\n')).not.toContain('Noté');
  });

  it('« avis sur Jean » rend l’avis à son auteur', async () => {
    const { handler, slack, feedback } = await setup();
    await feedback.answer('a', 'answered', 'solide', new Date());
    await handler.handleMessage(dm('avis sur Jean Dupont', '1700000000.000302'));
    expect(posted(slack).join('\n')).toContain('solide');
  });
});
