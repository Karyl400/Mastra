import { describe, it, expect } from 'vitest';

import {
  recordFailedLink,
  recordToolSpan,
  runInTurn,
  turnOfError,
} from '../../../src/shared/observability/turn-recorder';
import { threadKey } from '../../../src/shared/observability/thread-key';

describe('turn-recorder', () => {
  it('hors tour, les enregistreurs ne font rien et ne lèvent pas', () => {
    expect(() => recordFailedLink({ link: 'groq', status: 429, kind: 'quota' })).not.toThrow();
    expect(() => recordToolSpan({ tool: 'x', durationMs: 1, outcome: 'ok' })).not.toThrow();
  });

  it('rend ce qui a été enregistré pendant le tour', async () => {
    const { value, turn } = await runInTurn(async () => {
      recordFailedLink({ link: 'groq', status: 429, kind: 'quota' });
      await Promise.resolve();
      recordToolSpan({ tool: 'findPersonByName', durationMs: 12, outcome: 'ok' });
      return 'réponse';
    });
    expect(value).toBe('réponse');
    expect(turn.failedLinks).toEqual([{ link: 'groq', status: 429, kind: 'quota' }]);
    expect(turn.toolSpans).toEqual([{ tool: 'findPersonByName', durationMs: 12, outcome: 'ok' }]);
  });

  it('deux tours entrelacés ne mélangent rien', async () => {
    const tick = () => new Promise((r) => setTimeout(r, 1));
    const [a, b] = await Promise.all([
      runInTurn(async () => {
        await tick();
        recordToolSpan({ tool: 'a', durationMs: 1, outcome: 'ok' });
        await tick();
      }),
      runInTurn(async () => {
        recordToolSpan({ tool: 'b', durationMs: 1, outcome: 'ok' });
        await tick();
        recordToolSpan({ tool: 'b', durationMs: 2, outcome: 'threw' });
      }),
    ]);
    expect(a.turn.toolSpans.map((s) => s.tool)).toEqual(['a']);
    expect(b.turn.toolSpans.map((s) => s.tool)).toEqual(['b', 'b']);
  });

  it('un tour en échec garde son instantané sur l’erreur, relancée telle quelle', async () => {
    const boom = new Error('quota');
    await expect(
      runInTurn(async () => {
        recordFailedLink({ link: 'mistral', status: 429, kind: 'quota' });
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(turnOfError(boom)?.failedLinks).toHaveLength(1);
    expect(turnOfError(new Error('autre'))).toBeNull();
    expect(turnOfError('pas un objet')).toBeNull();
  });

  it('threadKey : 10 caractères hexadécimaux, stable, sans la clé en clair', () => {
    const key = threadKey('D0MOCKDM01');
    expect(key).toMatch(/^[0-9a-f]{10}$/);
    expect(threadKey('D0MOCKDM01')).toBe(key);
    expect(threadKey('C1:1700000000.1')).not.toBe(key);
  });
});
