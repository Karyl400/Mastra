import { describe, it, expect } from 'vitest';

import { probeModelChain, type LinkProbe } from '../../../src/shared/llm/model-health';

const chain = [
  { id: 'groq/a', model: 'm1' },
  { id: 'google/b', model: 'm2' },
  { id: 'mistral/c', model: 'm3' },
] as never;

describe('sonde quotidienne de la chaîne — un maillon mort ne doit plus rester invisible', () => {
  it('rend un verdict par maillon, dans l’ordre de la chaîne', async () => {
    const probe: LinkProbe = async (e) => ({ id: e.id!, ok: e.id !== 'mistral/c', ms: 1 });
    const results = await probeModelChain(chain, probe);
    expect(results.map((r) => [r.id, r.ok])).toEqual([
      ['groq/a', true],
      ['google/b', true],
      ['mistral/c', false],
    ]);
  });

  it('un échec isolé est retenté UNE fois — pas d’alerte sur un aléa réseau', async () => {
    const calls: string[] = [];
    const probe: LinkProbe = async (e) => {
      calls.push(e.id!);
      const first = calls.filter((id) => id === e.id).length === 1;
      return { id: e.id!, ok: !(e.id === 'groq/a' && first), ms: 1 };
    };
    const results = await probeModelChain(chain, probe);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(calls.filter((id) => id === 'groq/a')).toHaveLength(2);
    expect(calls.filter((id) => id === 'google/b')).toHaveLength(1);
  });
});
