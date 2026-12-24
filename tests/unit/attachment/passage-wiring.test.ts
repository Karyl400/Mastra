import { describe, expect, it } from 'vitest';

import { ingestAttachment } from '../../../src/features/attachment/application/services/ingest-attachment';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import { buildSlackRequestContext } from '../../../src/shared/slack-request-context';
import { makeReadAttachment } from '../../../src/features/attachment/application/tools/read-attachment';
import { InMemoryAttachmentTextRepository } from '../../../src/features/attachment/infrastructure/repositories/in-memory-attachment-text.repository';
import { InMemoryChunkIndexRepository } from '../../../src/features/attachment/infrastructure/repositories/in-memory-chunk-index.repository';
import type { TextEmbedder } from '../../../src/features/attachment/domain/ports/text-embedder';

const NOW = new Date('2026-12-24T10:00:00Z');
const MD = new TextEncoder().encode(
  '# Congés\nVingt-cinq jours par an.\n\n# Préavis\nTrois mois de préavis.',
);
const embedder: TextEmbedder = {
  embed: async (t) => t.map((x) => [x.includes('Préavis') ? 0 : 1, x.includes('Préavis') ? 1 : 0]),
};
const queryEmbedder: TextEmbedder = { embed: async () => [[0, 1]] };

const deps = (
  repository = new InMemoryAttachmentTextRepository(),
  chunks = new InMemoryChunkIndexRepository(),
) => ({
  repository,
  chunks,
  ingest: {
    download: async () => ({ ok: true as const, bytes: MD }),
    extractor: { extract: async () => ({ ok: true as const, text: new TextDecoder().decode(MD) }) },
    repository,
    index: { chunks, embedder },
    now: () => NOW,
  },
});

const input = {
  file: { id: 'F1', name: 'regles.md', url_private: 'https://files.slack.com/x' } as never,
  ownerSlackUserId: 'U1',
  conversationKey: 'D1',
};

describe('indexation et recherche de passages', () => {
  it('indexe à l’ingestion, puis la lecture avec query rend les passages cités', async () => {
    const d = deps();
    expect((await ingestAttachment(input, d.ingest as never)).ok).toBe(true);
    expect((await d.chunks.findByConversation('D1', NOW)).length).toBe(2);
    const tool = toMastraTool(
      makeReadAttachment({
        repository: d.repository,
        search: { chunks: d.chunks, embedder: queryEmbedder, now: () => NOW },
        now: () => NOW,
      }),
    );
    const ctx = buildSlackRequestContext({
      channel: 'D1',
      slackUserId: 'U1',
      accessLevel: 'readonly',
    });
    const out = await (
      tool.execute as (a: unknown, c: unknown) => Promise<{ mode?: string; content?: string }>
    )({ query: 'préavis' }, { requestContext: ctx });
    expect(out.mode).toBe('search');
    expect(out.content).toContain('[regles.md > Préavis]');
  });

  it('un échec d’indexation ne fait pas échouer le dépôt du document', async () => {
    const d = deps();
    const failing: TextEmbedder = {
      embed: async () => {
        throw new Error('modèle absent');
      },
    };
    const outcome = await ingestAttachment(input, {
      ...d.ingest,
      index: { chunks: d.chunks, embedder: failing },
    } as never);
    expect(outcome.ok).toBe(true);
    expect(await d.repository.findLatest('D1', NOW)).not.toBeNull();
  });
});
