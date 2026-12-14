import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { withLoopGuard, type RequestScope, type ToolSpec } from '../../../src/shared/agent-runtime';

function scope(): RequestScope {
  const map = new Map<string, unknown>();
  return { get: (key) => map.get(key), set: (key, value) => void map.set(key, value) };
}

function counting() {
  const state = { calls: 0 };
  const spec: ToolSpec = {
    id: 'generateDocument',
    description: 'x',
    effect: 'write-external',
    requiresApproval: false,
    requiredRight: 'self',
    optionalFieldsSafe: true,
    inputSchema: z.object({}).passthrough(),
    execute: async () => {
      state.calls += 1;
      return { sent: true };
    },
  };
  return { state, guarded: withLoopGuard(spec, 3) };
}

describe('withLoopGuard (A3)', () => {
  it('laisse passer 3 appels identiques et bloque le 4ᵉ sans exécuter', async () => {
    const { state, guarded } = counting();
    const request = scope();
    for (let i = 0; i < 3; i += 1) {
      await guarded.execute({ a: 1 }, { request });
    }
    const fourth = await guarded.execute({ a: 1 }, { request });
    expect(fourth).toEqual({ blocked: true, reason: 'loop_detected' });
    expect(state.calls).toBe(3);
  });

  it("ne confond pas des arguments différents, quel que soit l'ordre des clés", async () => {
    const { state, guarded } = counting();
    const request = scope();
    for (let i = 0; i < 4; i += 1) {
      await guarded.execute({ n: i }, { request });
    }
    await guarded.execute({ b: 1, a: 2 }, { request });
    await guarded.execute({ a: 2, b: 1 }, { request });
    expect(state.calls).toBe(6);
  });

  it('isole deux runs (deux scopes)', async () => {
    const { state, guarded } = counting();
    for (let i = 0; i < 4; i += 1) {
      await guarded.execute({}, { request: scope() });
    }
    expect(state.calls).toBe(4);
  });
});
