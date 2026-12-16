import { describe, it, expect } from 'vitest';

import { observeTurn } from '../../../src/features/notification/infrastructure/handlers/agent-pipeline';
import { auditFailedRun } from '../../../src/features/notification/infrastructure/handlers/agent-run-audit';
import { threadKey } from '../../../src/shared/observability/thread-key';

describe('observeTurn', () => {
  it('une pièce qui lève dégrade en undefined, sans propager', () => {
    const ctx = {
      get conversationId(): string {
        throw new Error('boom');
      },
    };
    expect(observeTurn(ctx as never, {} as never, {} as never, 'x')).toBeUndefined();
  });

  it('rend l’observation sur le chemin nominal', () => {
    const out = observeTurn(
      { conversationId: 'D1', isDirectMessage: true } as never,
      {} as never,
      {} as never,
      'x',
    );
    expect(out?.threadKey).toBe(threadKey('D1'));
  });
});

describe('auditFailedRun', () => {
  it('porte threadKey, jamais l’identifiant brut', () => {
    const rows: Array<{ details: Record<string, unknown> }> = [];
    auditFailedRun({ audit: (e: never) => rows.push(e) } as never, {
      agentId: 'a',
      error: new Error('x'),
      phase: 'p',
      startedAt: Date.now(),
      conversationId: 'D1:123',
    });
    expect(rows[0]!.details.threadKey).toBe(threadKey('D1:123'));
    expect(JSON.stringify(rows[0])).not.toContain('D1:123');
  });
});
