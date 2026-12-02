import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SlackMessageEvent } from '../../../src/features/notification/infrastructure/handlers/slack-events.handler';
import {
  FILE_REFUSAL_REPLIES,
  FILE_INGEST_REPLIES,
} from '../../../src/features/attachment/domain/services/intake-replies';
import { DEFAULT_DOCUMENT_REQUEST } from '../../../src/features/attachment/application/services/attachment-turn';
import { isAnsweredWithoutModel } from '../../../src/features/notification/domain/services/deterministic-replies';
import { makeGeneratingMastra, makeSlackHandler } from '../../helpers/slack-handler';

const FILE = {
  id: 'F1',
  name: 'contrat.pdf',
  size: 1000,
  url_private: 'https://files.slack.com/files-pri/T1-F1/contrat.pdf',
};

const upload = (over: Partial<SlackMessageEvent> = {}): SlackMessageEvent => ({
  type: 'message',
  subtype: 'file_share',
  user: 'U0BJBDGTJUD',
  text: 'Résume ce contrat',
  channel: 'D0MOCKDM01',
  channel_type: 'im',
  ts: '1700000000.000300',
  files: [FILE],
  ...over,
});

let generate: ReturnType<typeof vi.fn>;
let getAgent: ReturnType<typeof vi.fn>;
let attachmentTurn: ReturnType<typeof vi.fn>;

function build(turn?: ReturnType<typeof vi.fn> | null) {
  const mastra = makeGeneratingMastra('Voici le résumé.');
  generate = mastra.generate;
  getAgent = mastra.getAgent;
  attachmentTurn = turn ?? vi.fn().mockResolvedValue({ ok: true, kind: 'pdf', truncated: false });
  return makeSlackHandler({
    mastra: mastra.mastra,
    attachmentTurn: turn === null ? null : (attachmentTurn as never),
  });
}

beforeEach(() => vi.clearAllMocks());

describe('un fichier accepté', () => {
  it('est lu côté serveur, puis confié à documentReaderAgent', async () => {
    const { handler } = build();
    await handler.handleMessage(upload());
    expect(attachmentTurn).toHaveBeenCalledTimes(1);
    expect(attachmentTurn.mock.calls[0]![0]).toMatchObject({
      file: FILE,
      ownerSlackUserId: 'U0BJBDGTJUD',
      conversationKey: 'D0MOCKDM01',
    });
    expect(getAgent).toHaveBeenCalledWith('documentReaderAgent');
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('sans texte, reçoit une demande par défaut au lieu du refus « message sans contenu »', async () => {
    const { handler, slack } = build();
    await handler.handleMessage(upload({ text: '' }));
    expect(generate).toHaveBeenCalledTimes(1);
    const messages = JSON.stringify(generate.mock.calls[0]![0]);
    expect(messages).toContain(DEFAULT_DOCUMENT_REQUEST);
    expect(slack.chat.postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ text: FILE_REFUSAL_REPLIES.unsupported }),
    );
  });

  it('n’est PAS annoncé comme gratuit : il consomme du budget modèle', () => {
    const event = upload();
    expect(
      isAnsweredWithoutModel({
        text: event.text ?? '',
        subtype: event.subtype,
        files: event.files,
        isDirectMessage: true,
      }),
    ).toBe(false);
    expect(
      isAnsweredWithoutModel({
        text: '',
        subtype: 'file_share',
        files: [FILE],
        isDirectMessage: true,
      }),
    ).toBe(false);
  });
});

describe('un échec de lecture', () => {
  it('répond honnêtement, sans appeler le modèle', async () => {
    const turn = vi.fn().mockResolvedValue({ ok: false, reason: 'no_text' });
    const { handler, slack } = build(turn);
    await handler.handleMessage(upload());
    expect(generate).not.toHaveBeenCalled();
    expect(slack.chat.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ text: FILE_INGEST_REPLIES.no_text }),
    );
  });

  it('dit que la fonction est inactive quand rien n’est câblé', async () => {
    const { handler, slack } = build(null);
    await handler.handleMessage(upload());
    expect(generate).not.toHaveBeenCalled();
    expect(slack.chat.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ text: FILE_INGEST_REPLIES.unavailable }),
    );
  });
});

describe('un fichier refusé', () => {
  const cases: [string, Partial<SlackMessageEvent>, string][] = [
    ['autre type', { files: [{ ...FILE, name: 'a.exe' }] }, FILE_REFUSAL_REPLIES.unsupported],
    ['trop gros', { files: [{ ...FILE, size: 50_000_000 }] }, FILE_REFUSAL_REPLIES.too_large],
    ['plusieurs', { files: [FILE, FILE] }, FILE_REFUSAL_REPLIES.multiple],
  ];

  it.each(cases)(
    '%s : réponse écrite en dur, zéro appel de modèle, rien n’est lu',
    async (_n, over, reply) => {
      const { handler, slack } = build();
      await handler.handleMessage(upload(over));
      expect(attachmentTurn).not.toHaveBeenCalled();
      expect(generate).not.toHaveBeenCalled();
      expect(slack.chat.postMessage).toHaveBeenCalledWith(expect.objectContaining({ text: reply }));
    },
  );

  it.each(cases)('%s : le miroir le déclare gratuit', (_n, over) => {
    const event = upload(over);
    expect(
      isAnsweredWithoutModel({
        text: event.text ?? '',
        subtype: event.subtype,
        files: event.files,
        isDirectMessage: true,
      }),
    ).toBe(true);
  });
});
