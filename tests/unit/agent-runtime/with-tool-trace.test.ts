import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  withToolTrace,
  type ToolSpec,
  type ToolTraceEntry,
} from '../../../src/shared/agent-runtime';

function spec(execute: ToolSpec['execute']): ToolSpec {
  return {
    id: 'lookup',
    description: 'x',
    effect: 'read',
    requiresApproval: false,
    optionalFieldsSafe: true,
    inputSchema: z.object({}),
    execute,
  };
}

function collector() {
  const entries: ToolTraceEntry[] = [];
  return { entries, sink: { record: (entry: ToolTraceEntry) => void entries.push(entry) } };
}

describe('withToolTrace (A7)', () => {
  it('trace un refus avec son reason', async () => {
    const { entries, sink } = collector();
    const traced = withToolTrace(
      spec(async () => ({ found: false, reason: 'no_match' })),
      sink,
    );
    await traced.execute({}, { request: undefined });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tool: 'lookup', status: 'blocked', reason: 'no_match' });
    expect(entries[0].durationMs).toBeGreaterThanOrEqual(0);
  });

  it('trace un succès', async () => {
    const { entries, sink } = collector();
    await withToolTrace(
      spec(async () => ({ found: true })),
      sink,
    ).execute({}, { request: undefined });
    expect(entries[0].status).toBe('served');
  });

  it('trace une exception puis la relance', async () => {
    const { entries, sink } = collector();
    const traced = withToolTrace(
      spec(async () => {
        throw new Error('panne');
      }),
      sink,
    );
    await expect(traced.execute({}, { request: undefined })).rejects.toThrow('panne');
    expect(entries[0].status).toBe('error');
  });

  it("n'altère pas le résultat quand le sink lève", async () => {
    const sink = {
      record: () => {
        throw new Error('sink cassé');
      },
    };
    const traced = withToolTrace(
      spec(async () => ({ found: true })),
      sink,
    );
    await expect(traced.execute({}, { request: undefined })).resolves.toEqual({ found: true });
  });
});
