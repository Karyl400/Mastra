import { describe, it, expect, vi } from 'vitest';
import { LRUCache } from 'lru-cache';

import { claimEvent } from '../../../src/features/notification/infrastructure/handlers/event-dedup';
import type { SlackHandlerInternals } from '../../../src/features/notification/infrastructure/handlers/handler-internals';

function internals(repo: unknown = null) {
  const audit = vi.fn(async (_entry: unknown) => undefined);
  const self = {
    seenEvents: new LRUCache<string, { status: string; startedAt: number }>({ max: 100 }),
    inFlightGraceMs: 60_000,
    getDedupRepo: () => repo,
    audit,
  } as unknown as SlackHandlerInternals;
  return { self, audit };
}

describe('SLACK_DEDUP', () => {
  it('un premier passage n’écrit rien', async () => {
    const { self, audit } = internals();
    expect(await claimEvent(self, 'ts:C1:1', null)).toBe(true);
    expect(audit).not.toHaveBeenCalled();
  });

  it('un doublon local écrit duplicate_local avec le numéro de rejeu', async () => {
    const { self, audit } = internals();
    await claimEvent(self, 'ts:C1:1', null);
    expect(await claimEvent(self, 'ts:C1:1', '1')).toBe(false);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SLACK_DEDUP',
        details: { outcome: 'duplicate_local', retryNum: 1 },
      }),
    );
  });

  it('une prise refusée par une autre instance écrit duplicate_shared', async () => {
    const repo = { claim: async () => ({ granted: false, status: 'in-flight', ageMs: 5 }) };
    const { self, audit } = internals(repo);
    expect(await claimEvent(self, 'ts:C1:2', '2')).toBe(false);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ details: { outcome: 'duplicate_shared', retryNum: 2 } }),
    );
  });

  it('une prise reprise écrit reclaimed_shared', async () => {
    const repo = { claim: async () => ({ granted: true, reclaimed: true }) };
    const { self, audit } = internals(repo);
    expect(await claimEvent(self, 'ts:C1:3', null)).toBe(true);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ details: { outcome: 'reclaimed_shared', retryNum: null } }),
    );
  });

  it('aucune clé de contenu ni identifiant de personne dans la trace', async () => {
    const { self, audit } = internals();
    await claimEvent(self, 'ts:C1:4', null);
    await claimEvent(self, 'ts:C1:4', null);
    const entry = audit.mock.calls[0]![0] as { details: object; actorId: string };
    expect(Object.keys(entry.details).sort()).toEqual(['outcome', 'retryNum']);
    expect(entry.actorId).toBe('slack');
  });
});
