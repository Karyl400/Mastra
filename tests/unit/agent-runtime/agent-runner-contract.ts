import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  defineAgent,
  type AgentRunner,
  type RequestScope,
  type ToolSpec,
} from '../../../src/shared/agent-runtime';
import type { Scenario } from '../../../src/infrastructure/agent-runtimes/fake/scenario';

function scope(values: Record<string, unknown>): RequestScope {
  const map = new Map(Object.entries(values));
  return { get: (key) => map.get(key), set: (key, value) => void map.set(key, value) };
}

function probeTool(id: string, seen: unknown[], extra: Partial<ToolSpec> = {}): ToolSpec {
  return {
    id,
    description: id,
    effect: 'read',
    requiresApproval: false,
    optionalFieldsSafe: true,
    inputSchema: z.object({}).passthrough(),
    execute: async (input, ctx) => {
      seen.push({ input, who: ctx.request?.get('who') });
      return { ok: true };
    },
    ...extra,
  };
}

export function agentRunnerContract(label: string, makeRunner: (s: Scenario) => AgentRunner): void {
  describe(`contrat AgentRunner — ${label}`, () => {
    const call = (name: string, input: unknown = {}) => ({ call: { name, input } });

    it('rend le texte et trace les appels sous leur nom', async () => {
      const seen: unknown[] = [];
      const agent = defineAgent({ id: 'a', instructions: 'x', tools: [probeTool('lookup', seen)] });
      const runner = makeRunner({ steps: [call('lookup', { q: 1 }), { text: 'fini' }] });
      const run = await runner.run(agent, [], {});
      expect(run.text).toBe('fini');
      expect(run.status).toBe('completed');
      expect(run.toolCalls).toEqual([{ name: 'lookup', input: { q: 1 } }]);
    });

    it('rend null, et non [], quand la trace est illisible', async () => {
      const agent = defineAgent({ id: 'a', instructions: 'x', tools: [] });
      const run = await makeRunner({ steps: [], unreadableTrace: true }).run(agent, [], {});
      expect(run.toolCalls).toBeNull();
    });

    it("ne perd pas l'erreur d'un outil : rejetée, ou lisible dans toolResultsText", async () => {
      const boom = probeTool('boom', [], {
        execute: async () => {
          throw new Error('panne');
        },
      });
      const agent = defineAgent({ id: 'a', instructions: 'x', tools: [boom] });
      const outcome = await makeRunner({ steps: [call('boom')] })
        .run(agent, [], {})
        .then(
          (run) => run.toolResultsText,
          (error: Error) => error.message,
        );
      expect(outcome).toContain('panne');
    });

    it("donne le RequestScope à l'outil", async () => {
      const seen: unknown[] = [];
      const agent = defineAgent({ id: 'a', instructions: 'x', tools: [probeTool('who', seen)] });
      await makeRunner({ steps: [call('who')] }).run(agent, [], { request: scope({ who: 'U1' }) });
      expect(seen).toEqual([{ input: {}, who: 'U1' }]);
    });

    it('coupe au-delà de maxSteps', async () => {
      const agent = defineAgent({
        id: 'a',
        instructions: 'x',
        tools: [probeTool('t', [])],
        bounds: { maxSteps: 2 },
      });
      const run = await makeRunner({ steps: [call('t'), call('t'), call('t')] }).run(agent, [], {});
      expect(run.status).toBe('cut');
      expect(run.toolCalls).toHaveLength(2);
    });

    it("suspend avant un outil à approbation, puis l'exécute ou non selon la décision", async () => {
      const seen: unknown[] = [];
      const gated = probeTool('send', seen, { requiresApproval: true, effect: 'write-internal' });
      const agent = defineAgent({ id: 'a', instructions: 'x', tools: [gated] });
      const runner = makeRunner({ steps: [call('send'), { text: 'envoyé' }] });
      if (!runner.capabilities.resume) {
        return;
      }
      const first = await runner.run(agent, [], {});
      expect(first.status).toBe('suspended');
      expect(first.suspension?.tool).toBe('send');
      expect(seen).toHaveLength(0);
      const done = await runner.resume(first.runId, 'approve');
      expect(done.status).toBe('completed');
      expect(seen).toHaveLength(1);
      const second = await runner.run(agent, [], {});
      const denied = await runner.resume(second.runId, 'deny');
      expect(denied.toolCalls).toEqual([]);
      expect(seen).toHaveLength(1);
    });
  });
}
