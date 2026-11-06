import { describe, expect, it, vi } from 'vitest';

import {
  CURTAIN_BATCH_SIZE,
  runFactCurtain,
  sweepFactCurtain,
  SWEEP_MAX_BATCHES,
} from '../../../src/features/knowledge/application/services/fact-curtain.service';
import { InMemoryMessageArchiveRepository } from '../../../src/features/knowledge/infrastructure/repositories/in-memory-message-archive.repository';
import { InMemoryKnowledgeFactRepository } from '../../../src/features/knowledge/infrastructure/repositories/in-memory-knowledge-fact.repository';

const HOUR = 60 * 60 * 1000;

function msg(id: string, channelId: string, ageMs: number) {
  return {
    id,
    channelId,
    slackUserId: 'U1',
    text: `message ${id}`,
    threadTs: null,
    postedAt: Date.now() - ageMs,
  };
}

describe('le rideau déclenché par le cron — le max_wait qui manquait au lot de cinq', () => {
  it('un reliquat de MOINS de cinq messages, vieux de 20 h, est traité par le balayage', async () => {
    const archive = new InMemoryMessageArchiveRepository();
    const facts = new InMemoryKnowledgeFactRepository();
    for (const i of [1, 2]) {
      await archive.archive(msg(`C1:${i}`, 'C1', 20 * HOUR));
    }
    const summarize = vi.fn().mockResolvedValue([]);

    const report = await sweepFactCurtain({ archive, facts, summarizer: { summarize } });

    expect(summarize).toHaveBeenCalledTimes(1);
    expect(report.examined).toBe(2);
    expect(await archive.findPendingDistillation(48 * HOUR, 10)).toHaveLength(0);
  });

  it('borné : au plus SWEEP_MAX_BATCHES appels de modèle par passage', async () => {
    const archive = new InMemoryMessageArchiveRepository();
    const facts = new InMemoryKnowledgeFactRepository();
    for (let i = 0; i < CURTAIN_BATCH_SIZE * (SWEEP_MAX_BATCHES + 2); i += 1) {
      await archive.archive(msg(`C1:${i}`, 'C1', HOUR + i));
    }
    const summarize = vi.fn().mockResolvedValue([]);

    await sweepFactCurtain({ archive, facts, summarizer: { summarize } });

    expect(summarize).toHaveBeenCalledTimes(SWEEP_MAX_BATCHES);
  });

  it('un DM resté en attente n’est JAMAIS envoyé au modèle — il est seulement marqué', async () => {
    const archive = new InMemoryMessageArchiveRepository();
    const facts = new InMemoryKnowledgeFactRepository();
    await archive.archive(msg('D1:1', 'D0BM9MK9QJV', HOUR));
    await archive.archive(msg('C1:1', 'C1', HOUR));
    const summarize = vi.fn().mockResolvedValue([]);

    await sweepFactCurtain({ archive, facts, summarizer: { summarize } });

    const sent = summarize.mock.calls.flatMap((call) => call[0] as { id: string }[]);
    expect(sent.map((m) => m.id)).toEqual(['C1:1']);
    expect(await archive.findPendingDistillation(48 * HOUR, 10)).toHaveLength(0);
  });

  it('le chemin d’ingestion garde son lot de cinq — rien ne change pour lui', async () => {
    const archive = new InMemoryMessageArchiveRepository();
    const facts = new InMemoryKnowledgeFactRepository();
    await archive.archive(msg('C1:1', 'C1', HOUR));
    const summarize = vi.fn();

    const report = await runFactCurtain({ archive, facts, summarizer: { summarize } });

    expect(report.examined).toBe(0);
    expect(summarize).not.toHaveBeenCalled();
  });
});
