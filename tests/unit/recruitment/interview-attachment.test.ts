import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { settlePendingEmail } from '../../../src/features/recruitment/application/services/settle-pending-email';
import {
  interviewAttachmentName,
  loadInterviewAttachment,
} from '../../../src/features/recruitment/application/services/attachment/interview-attachment';
import { buildInterviewConfirmText } from '../../../src/features/recruitment/infrastructure/handlers/interview-confirm-text';
import { InMemoryPendingInterviewEmailRepository } from '../../../src/features/recruitment/infrastructure/repositories/in-memory-pending-email.repository';
import type { PendingInterviewEmail } from '../../../src/features/recruitment/domain/ports/pending-email.repository';

const NOW = new Date('2026-08-01T08:00:00.000Z');

const row: PendingInterviewEmail = {
  conversationId: 'D0KARYL',
  requesterUserId: 'U0KARYL',
  to: 'jean@exemple.com',
  candidateName: 'Jean DUPONT',
  startsAt: '2026-09-15T13:00:00.000Z',
  position: null,
  location: null,
  replyTo: null,
  createdAt: NOW,
};

const FILE = {
  filename: 'accueil.pdf',
  bytes: new Uint8Array([1, 2]),
  mimeType: 'application/pdf',
};

async function run(attachment: () => Promise<typeof FILE | null>) {
  const repo = new InMemoryPendingInterviewEmailRepository();
  await repo.save(row);
  const sendEmail = vi.fn(async (..._args: unknown[]) => undefined);
  const outcome = await settlePendingEmail(
    { pending: repo, sendEmail, attachment, now: () => NOW },
    row,
    'U0KARYL',
  );
  return { outcome, sendEmail, repo };
}

describe('document d’accueil joint à l’invitation', () => {
  it('joint le document à l’email', async () => {
    const { outcome, sendEmail } = await run(async () => FILE);
    expect(outcome.kind).toBe('sent');
    expect(sendEmail.mock.calls[0]?.[3]).toEqual([FILE]);
  });

  it('sans document configuré, l’email part sans pièce jointe', async () => {
    const { outcome, sendEmail } = await run(async () => null);
    expect(outcome.kind).toBe('sent');
    expect(sendEmail.mock.calls[0]?.[3]).toBeUndefined();
  });

  it('fichier illisible : rien ne part et la préparation reste', async () => {
    const { outcome, sendEmail, repo } = await run(async () => {
      throw new Error('ENOENT');
    });
    expect(outcome.kind).toBe('failed');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await repo.find('D0KARYL')).not.toBeNull();
  });
});

describe('chargement du document', () => {
  it('ignore une variable absente ou une extension non prévue', () => {
    expect(interviewAttachmentName({})).toBeNull();
    expect(interviewAttachmentName({ RECRUITMENT_ATTACHMENT_PATH: '/x/secret.exe' })).toBeNull();
  });

  it('lit le fichier et ne rend que son nom', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'accueil-'));
    const path = join(dir, 'Accueil.PDF');
    writeFileSync(path, 'contenu');
    const env = { RECRUITMENT_ATTACHMENT_PATH: path };

    expect(interviewAttachmentName(env)).toBe('Accueil.PDF');
    const file = await loadInterviewAttachment(env);
    expect(file?.filename).toBe('Accueil.PDF');
    expect(file?.mimeType).toBe('application/pdf');
    expect(Buffer.from(file?.bytes ?? []).toString()).toBe('contenu');
  });

  it('la question de confirmation nomme le fichier quand il est configuré', () => {
    const input = {
      payload: { to: 'jean@exemple.com' },
      humanReadableDate: 'jeudi',
      subject: 's',
      body: 'b',
    };
    expect(buildInterviewConfirmText(input)).not.toContain('sera joint');
    vi.stubEnv('RECRUITMENT_ATTACHMENT_PATH', '/srv/Accueil.pdf');
    expect(buildInterviewConfirmText(input)).toContain('« Accueil.pdf » sera joint');
    vi.unstubAllEnvs();
  });
});
