import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { withAttachmentErasure } from '../../../src/mastra/attachment-tools';
import { InMemoryAttachmentTextRepository } from '../../../src/features/attachment/infrastructure/repositories/in-memory-attachment-text.repository';

const row = (owner: string, key: string) => ({
  id: `${owner}-${key}`,
  ownerSlackUserId: owner,
  conversationKey: key,
  filename: 'a.md',
  kind: 'markdown' as const,
  sha256: 'x'.repeat(64),
  text: 'secret',
  truncated: false,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  expiresAt: new Date('2027-01-01T10:00:00Z'),
});

const inner = { forget: async () => ({ messages: 2, facts: 1, partial: false }) };

describe('oubli des documents lus', () => {
  it('emporte les documents de la personne qui demande, et seulement les siens', async () => {
    const repository = new InMemoryAttachmentTextRepository();
    await repository.save(row('U1', 'D1'));
    await repository.save(row('U2', 'D2'));
    const report = await withAttachmentErasure(inner, repository).forget({ slackUserId: 'U1' });
    expect(report).toEqual({ messages: 3, facts: 1, partial: false });
    const now = new Date('2026-12-02T00:00:00Z');
    expect(await repository.findLatest('D1', now)).toBeNull();
    expect(await repository.findLatest('D2', now)).not.toBeNull();
  });

  it('se déclare partiel, sans mentir, quand la suppression échoue', async () => {
    const repository = new InMemoryAttachmentTextRepository();
    repository.forgetOwner = async () => {
      throw new Error('db down');
    };
    const report = await withAttachmentErasure(inner, repository).forget({ slackUserId: 'U1' });
    expect(report.partial).toBe(true);
  });
});

function sourcesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sourcesUnder(full) : [full];
  });
}

describe('le texte d’un document n’entre jamais dans la connaissance', () => {
  it('aucun fichier de la feature attachment n’importe la feature knowledge', () => {
    const root = path.resolve(__dirname, '../../../src/features/attachment');
    const offenders = sourcesUnder(root).filter((file) =>
      /from '[^']*\/knowledge\//.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
