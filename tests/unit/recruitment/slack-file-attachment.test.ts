import { describe, expect, it, vi } from 'vitest';
import { RequestContext } from '@mastra/core/request-context';

import {
  readAttachedFile,
  writeAttachedFile,
} from '../../../src/shared/interview/attached-file-note';
import { chooseAttachment } from '../../../src/features/recruitment/application/services/attachment/choose-attachment';
import { newPendingInvite } from '../../../src/features/recruitment/application/services/pending-email/new-pending-invite';
import { buildInterviewConfirmText } from '../../../src/features/recruitment/infrastructure/handlers/interview-confirm-text';
import { buildTurnRequestContext } from '../../../src/features/notification/infrastructure/handlers/attachment/turn-request-context';
import { explainRoute } from '../../../src/features/notification/domain/services/agent-routing';
import { makeSlackFileLoader } from '../../../src/features/notification/infrastructure/handlers/attachment/slack-interview-attachment';

const pending = {
  conversationId: 'D1',
  requesterUserId: 'U1',
  to: 'a@b.fr',
  startsAt: '2026-12-20T14:00:00.000Z',
  createdAt: new Date(),
};

describe('pièce jointe choisie dans Slack', () => {
  it('le contexte garde le fichier accepté et ignore le reste', () => {
    const ok = buildTurnRequestContext({
      channel: 'D1',
      event: {
        ts: '1',
        files: [
          { id: 'F1', name: 'bienvenue.pdf', size: 1000, url_private: 'https://files.slack.com/x' },
        ],
      },
    });
    expect(readAttachedFile(ok)).toEqual({ id: 'F1', name: 'bienvenue.pdf' });
    const refused = buildTurnRequestContext({
      channel: 'D1',
      event: {
        ts: '1',
        files: [
          { id: 'F2', name: 'virus.exe', size: 10, url_private: 'https://files.slack.com/y' },
        ],
      },
    });
    expect(readAttachedFile(refused)).toBeUndefined();
  });

  it('une note illisible ne donne aucun fichier', () => {
    const context = new RequestContext();
    context.set('slackAttachedFile', '{pas du json');
    expect(readAttachedFile(context)).toBeUndefined();
    writeAttachedFile(context, undefined);
    expect(readAttachedFile(context)).toBeUndefined();
  });

  it('la préparation porte l’identifiant et le nom, jamais le contenu', () => {
    const invite = newPendingInvite({
      conversationId: 'D1',
      createdAt: new Date(),
      data: { candidateEmail: 'a@b.fr' } as never,
      slack: { userId: 'U1' },
      schedule: { at: new Date('2026-12-20T14:00:00Z') },
      replyTo: undefined,
      attachment: { id: 'F1', name: 'bienvenue.pdf' },
    });
    expect(invite.attachmentFileId).toBe('F1');
    expect(invite.attachmentName).toBe('bienvenue.pdf');
  });

  it('la question annonce le fichier choisi', () => {
    const text = buildInterviewConfirmText({
      payload: { to: 'a@b.fr', attachmentName: 'bienvenue.pdf', reminder: false },
      humanReadableDate: 'dimanche',
      subject: 's',
      body: 'b',
    });
    expect(text).toContain('Le document « bienvenue.pdf » sera joint');
  });

  it('au « oui », le fichier Slack est chargé, et son absence de chargeur lève', async () => {
    const file = {
      filename: 'bienvenue.pdf',
      bytes: new Uint8Array([1]),
      mimeType: 'application/pdf',
    };
    const slackFile = vi.fn().mockResolvedValue(file);
    const chosen = { ...pending, attachmentFileId: 'F1', attachmentName: 'bienvenue.pdf' };
    await expect(chooseAttachment(slackFile)(chosen)).resolves.toBe(file);
    expect(slackFile).toHaveBeenCalledWith('F1', 'bienvenue.pdf');
    await expect(chooseAttachment(undefined)(chosen)).rejects.toThrow('slack_file_loader_missing');
  });

  it('sans fichier choisi, retombe sur le document du serveur (aucun ici)', async () => {
    await expect(chooseAttachment(vi.fn())(pending)).resolves.toBeNull();
  });

  it('une demande d’entretien est reconnue comme telle par le routage', () => {
    const phrase =
      'Envoie un email d’entretien à karyl@exemple.com pour le 20 Décembre à 14h, avec la pièce jointe';
    expect(explainRoute(phrase).agentId).toBe('recruitmentAgent');
    expect(explainRoute('Que contient ce document ?').agentId).not.toBe('recruitmentAgent');
  });

  it('le chargeur refuse un fichier dont le contenu ne correspond pas au nom', async () => {
    const client = {
      files: {
        info: vi.fn().mockResolvedValue({ file: { url_private: 'https://evil.example/x' } }),
      },
    };
    const load = makeSlackFileLoader(client as never, 'xoxb');
    await expect(load('F1', 'a.pdf')).rejects.toThrow('slack_file_download_failed');
  });
});
