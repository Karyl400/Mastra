import { describe, expect, it, vi } from 'vitest';

import { admitTurn } from '../../../src/features/notification/infrastructure/handlers/attachment/admit-turn';

const pdf = {
  id: 'F1',
  name: 'bienvenue.pdf',
  size: 1000,
  url_private: 'https://files.slack.com/x',
};

function setup(text: string, files = [pdf]) {
  const ingest = vi.fn();
  const postMessage = vi.fn().mockResolvedValue({ ok: true });
  const self = {
    attachmentTurn: ingest,
    slack: { chat: { postMessage } },
    audit: vi.fn(),
    getDirectoryRepo: () => null,
    now: () => new Date(),
  };
  const context = {
    event: { ts: '1', files },
    text,
    channel: 'D1',
    threadTs: undefined,
    conversationId: 'D1',
    user: 'U1',
    isDirectMessage: true,
  };
  return { self, context, ingest };
}

describe('demande d’entretien avec un fichier joint', () => {
  it('ne bascule pas vers le lecteur de document', async () => {
    const { self, context, ingest } = setup(
      'Envoie un email d’entretien à a@b.fr pour le 20 Décembre à 14h',
    );
    const turn = await admitTurn(self as never, context as never, 'recruiter').catch(
      (error) => error,
    );
    expect(ingest).not.toHaveBeenCalled();
    expect(turn).not.toMatchObject({ forcedAgentId: expect.anything() });
  });

  it('un fichier d’un type refusé reçoit une réponse, pas un silence', async () => {
    const exe = { ...pdf, name: 'virus.exe' };
    const { self, context } = setup('Envoie un email d’entretien à a@b.fr', [exe]);
    const turn = await admitTurn(self as never, context as never, 'recruiter');
    expect(turn).toBeNull();
    expect(self.slack.chat.postMessage).toHaveBeenCalled();
  });
});
