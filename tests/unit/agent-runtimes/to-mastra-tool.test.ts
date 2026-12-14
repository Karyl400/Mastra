import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import type { ToolSpec } from '../../../src/shared/agent-runtime';

const spec: ToolSpec<{ q: string }, { found: boolean; who: unknown }> = {
  id: 'lookup',
  description: 'cherche',
  effect: 'read',
  requiresApproval: false,
  optionalFieldsSafe: false,
  inputSchema: z.object({ q: z.string() }),
  execute: async (input, ctx) => ({ found: input.q === 'a', who: ctx.request?.get('who') }),
};

describe('toMastraTool', () => {
  it('conserve identifiant, description et strict: false', () => {
    const tool = toMastraTool(spec) as unknown as Record<string, unknown>;
    expect(tool.id).toBe('lookup');
    expect(tool.description).toBe('cherche');
    expect(tool.strict).toBe(false);
  });

  it('rend exactement la sortie de la spec et transmet requestContext comme request', async () => {
    const tool = toMastraTool(spec) as unknown as {
      execute: (input: unknown, ctx: unknown) => Promise<unknown>;
    };
    const requestContext = new Map([['who', 'U1']]);
    const result = await tool.execute({ q: 'a' }, { requestContext });
    expect(result).toEqual({ found: true, who: 'U1' });
  });
});
