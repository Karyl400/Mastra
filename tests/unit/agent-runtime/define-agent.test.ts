import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  DEFAULT_BOUNDS,
  defineAgent,
  type ToolEffect,
  type ToolSpec,
} from '../../../src/shared/agent-runtime';

function tool(id: string, effect: ToolEffect, extra: Partial<ToolSpec> = {}): ToolSpec {
  return {
    id,
    description: id,
    effect,
    requiresApproval: false,
    optionalFieldsSafe: true,
    inputSchema: z.object({}),
    execute: async () => ({}),
    ...extra,
  };
}

describe('defineAgent', () => {
  it('refuse plus de 15 outils', () => {
    const tools = Array.from({ length: 16 }, (_, i) => tool(`t${i}`, 'read'));
    expect(() => defineAgent({ id: 'a', instructions: 'x', tools })).toThrow(/au plus 15/);
  });

  it('refuse une écriture externe sans approbation ni droit', () => {
    expect(() =>
      defineAgent({ id: 'a', instructions: 'x', tools: [tool('send', 'write-external')] }),
    ).toThrow(/write-external/);
  });

  it('accepte une écriture externe protégée par un droit ou une approbation', () => {
    expect(() =>
      defineAgent({
        id: 'a',
        instructions: 'x',
        tools: [tool('send', 'write-external', { requiredRight: 'self' })],
      }),
    ).not.toThrow();
    expect(() =>
      defineAgent({
        id: 'a',
        instructions: 'x',
        tools: [tool('send', 'write-external', { requiresApproval: true })],
      }),
    ).not.toThrow();
  });

  it('refuse une lecture agrégée jointe à une écriture externe', () => {
    expect(() =>
      defineAgent({
        id: 'a',
        instructions: 'x',
        tools: [
          tool('getChannelHistory', 'read'),
          tool('send', 'write-external', { requiredRight: 'self' }),
        ],
      }),
    ).toThrow(/lecture agrégée/);
  });

  it('applique les bornes par défaut et laisse les surcharger', () => {
    const spec = defineAgent({ id: 'a', instructions: 'x', tools: [], bounds: { maxSteps: 3 } });
    expect(spec.bounds).toEqual({ ...DEFAULT_BOUNDS, maxSteps: 3 });
  });
});
