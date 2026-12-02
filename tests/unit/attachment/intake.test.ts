import { describe, expect, it, vi } from 'vitest';
import { classifyFiles } from '../../../src/features/attachment/domain/services/file-intake';
import { isSlackFileUrl } from '../../../src/features/attachment/domain/services/slack-file-url';
import { storedFilename } from '../../../src/features/attachment/domain/services/stored-filename';
import { downloadSlackFile } from '../../../src/features/attachment/infrastructure/services/slack-file-downloader';
import { ingestAttachment } from '../../../src/features/attachment/application/services/ingest-attachment';
import { InMemoryAttachmentTextRepository } from '../../../src/features/attachment/infrastructure/repositories/in-memory-attachment-text.repository';
import { AttachmentTextExtractorService } from '../../../src/features/attachment/infrastructure/services/attachment-text-extractor.service';
import { MAX_FILE_BYTES } from '../../../src/features/attachment/domain/services/attachment-policy';

const URL_OK = 'https://files.slack.com/files-pri/T1-F1/doc.md';
const file = (over = {}) => ({
  id: 'F1',
  name: 'notes.md',
  size: 100,
  url_private: URL_OK,
  ...over,
});

describe('classifyFiles', () => {
  it('ne voit rien sans fichier', () => {
    expect(classifyFiles(undefined).verdict).toBe('none');
    expect(classifyFiles([]).verdict).toBe('none');
  });
  it('accepte pdf, docx et md, majuscules comprises', () => {
    for (const name of ['a.pdf', 'B.DOCX', 'c.md']) {
      expect(classifyFiles([file({ name })]).verdict).toBe('accepted');
    }
  });
  it('refuse un autre type, un fichier trop gros, ou plusieurs fichiers', () => {
    expect(classifyFiles([file({ name: 'a.exe' })]).verdict).toBe('unsupported');
    expect(classifyFiles([file({ name: 'a.txt' })]).verdict).toBe('unsupported');
    expect(classifyFiles([file({ size: MAX_FILE_BYTES + 1 })]).verdict).toBe('too_large');
    expect(classifyFiles([file({ size: undefined })]).verdict).toBe('too_large');
    expect(classifyFiles([file(), file()]).verdict).toBe('multiple');
  });
  it('refuse un fichier sans adresse de téléchargement', () => {
    expect(classifyFiles([file({ url_private: undefined })]).verdict).toBe('unsupported');
  });
});

describe('isSlackFileUrl', () => {
  it('n’accepte que https sur files.slack.com, sans identifiants', () => {
    expect(isSlackFileUrl(URL_OK)).toBe(true);
    for (const bad of [
      'http://files.slack.com/x',
      'https://files.slack.com.evil.com/x',
      'https://evil.com/files.slack.com',
      'https://user@files.slack.com/x',
      'https://slack.com/x',
      'pas une url',
    ]) {
      expect(isSlackFileUrl(bad), bad).toBe(false);
    }
  });
});

describe('storedFilename', () => {
  it('dérive par liste blanche', () => {
    expect(storedFilename('../../etc/passwd.md', 'markdown')).toBe('etc-passwd.md');
    expect(storedFilename('Café Résumé.DOCX', 'docx')).toBe('cafe-resume.docx');
    expect(storedFilename('###.pdf', 'pdf')).toBe('document.pdf');
  });
});

function bodyOf(bytes: Uint8Array, status = 200, type = 'application/octet-stream') {
  return new Response(Buffer.from(bytes), { status, headers: { 'content-type': type } });
}

describe('downloadSlackFile', () => {
  it('n’envoie jamais le jeton vers un autre hôte', async () => {
    const fetchImpl = vi.fn();
    const result = await downloadSlackFile('https://evil.com/x', 'xoxb-secret', fetchImpl);
    expect(result).toEqual({ ok: false, reason: 'download_failed' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('envoie le jeton à Slack et ne suit aucune redirection', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(bodyOf(new Uint8Array([65])));
    await downloadSlackFile(URL_OK, 'xoxb-secret', fetchImpl);
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect(init.redirect).toBe('manual');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer xoxb-secret');
  });
  it('traite une redirection comme un échec', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 302 }));
    expect(await downloadSlackFile(URL_OK, 't', fetchImpl)).toEqual({
      ok: false,
      reason: 'download_failed',
    });
  });
  it('reconnaît la page de connexion servie sans le droit de lecture', async () => {
    const html = bodyOf(new TextEncoder().encode('<html>'), 200, 'text/html; charset=utf-8');
    const fetchImpl = vi.fn().mockResolvedValue(html);
    expect(await downloadSlackFile(URL_OK, 't', fetchImpl)).toEqual({
      ok: false,
      reason: 'missing_scope',
    });
  });
  it('abandonne un corps qui dépasse le plafond, même si la taille annoncée mentait', async () => {
    const big = bodyOf(new Uint8Array(MAX_FILE_BYTES + 10));
    const fetchImpl = vi.fn().mockResolvedValue(big);
    expect((await downloadSlackFile(URL_OK, 't', fetchImpl)).ok).toBe(false);
  });
  it('rend les octets reçus', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(bodyOf(new Uint8Array([1, 2, 3])));
    const result = await downloadSlackFile(URL_OK, 't', fetchImpl);
    expect(result.ok && Array.from(result.bytes)).toEqual([1, 2, 3]);
  });
});

function setup(bytes: Uint8Array | 'fail') {
  const repository = new InMemoryAttachmentTextRepository();
  const download = async () =>
    bytes === 'fail'
      ? ({ ok: false, reason: 'download_failed' } as const)
      : ({ ok: true, bytes } as const);
  const deps = {
    download,
    extractor: new AttachmentTextExtractorService(),
    repository,
    now: () => new Date('2026-12-01T10:00:00Z'),
  };
  return { repository, deps };
}
const input = { file: file(), ownerSlackUserId: 'U1', conversationKey: 'D1' };

describe('ingestAttachment', () => {
  it('enregistre le texte lu, avec expiration', async () => {
    const { repository, deps } = setup(new TextEncoder().encode('# Titre\n\nBonjour le monde'));
    const outcome = await ingestAttachment(input, deps);
    expect(outcome).toEqual({ ok: true, kind: 'markdown', truncated: false });
    const row = await repository.findLatest('D1', new Date('2026-12-02T00:00:00Z'));
    expect(row?.text).toContain('Bonjour le monde');
    expect(row?.filename).toBe('notes.md');
    expect(row?.sha256).toHaveLength(64);
    expect(row!.expiresAt.getTime()).toBeGreaterThan(row!.createdAt.getTime());
  });
  it('refuse un contenu qui ne correspond pas à son nom, sans rien enregistrer', async () => {
    const { repository, deps } = setup(new Uint8Array([0x4d, 0x5a, 0, 1, 2]));
    expect(await ingestAttachment(input, deps)).toEqual({ ok: false, reason: 'wrong_type' });
    expect(await repository.findLatest('D1', new Date('2026-12-02T00:00:00Z'))).toBeNull();
  });
  it('rend no_text pour un document vide, jamais un texte vide', async () => {
    const { repository, deps } = setup(new TextEncoder().encode('   \n  '));
    expect(await ingestAttachment(input, deps)).toEqual({ ok: false, reason: 'no_text' });
    expect(await repository.findLatest('D1', new Date('2026-12-02T00:00:00Z'))).toBeNull();
  });
  it('relaie l’échec de téléchargement', async () => {
    const { deps } = setup('fail');
    expect(await ingestAttachment(input, deps)).toEqual({ ok: false, reason: 'download_failed' });
  });
  it('dit storage_failed quand la base refuse', async () => {
    const { repository, deps } = setup(new TextEncoder().encode('texte'));
    repository.save = async () => {
      throw new Error('db down');
    };
    expect(await ingestAttachment(input, deps)).toEqual({ ok: false, reason: 'storage_failed' });
  });
  it('tronque et le dit quand le texte dépasse le plafond de stockage', async () => {
    const { deps } = setup(new TextEncoder().encode('mot '.repeat(20_000)));
    const outcome = await ingestAttachment(input, deps);
    expect(outcome.ok && outcome.truncated).toBe(true);
  });
});
