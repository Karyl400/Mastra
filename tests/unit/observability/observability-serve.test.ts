import { describe, it, expect, beforeEach, vi } from 'vitest';

import { resetFactsCache, serveSignals } from '../../../src/api/observability-serve';
import { emptyFacts, runFact } from '../../helpers/observability-facts';

const TOKEN = 'jeton-de-test-de-trente-deux-caracteres';

function input(over: Partial<Parameters<typeof serveSignals>[0]> = {}) {
  const readFacts = vi.fn().mockResolvedValue(emptyFacts({ runs: [runFact()] }));
  return {
    readFacts,
    args: {
      authorization: `Bearer ${TOKEN}`,
      token: TOKEN,
      query: {},
      now: new Date(),
      repository: { readFacts },
      deploymentCommit: null,
      ...over,
    },
  };
}

beforeEach(() => resetFactsCache());

describe('serveSignals', () => {
  it('503 sans DASHBOARD_TOKEN, 401 sur un mauvais jeton', async () => {
    expect((await serveSignals(input({ token: undefined }).args)).status).toBe(503);
    expect((await serveSignals(input({ authorization: 'Bearer faux' }).args)).status).toBe(401);
  });

  it.each(['window=30d', 'agent=xxx', 'link=openai', 'surface=mpim'])(
    '400 invalid_filter sur %s, sans lecture',
    async (pair) => {
      const [k, v] = pair.split('=') as [string, string];
      const { args, readFacts } = input({ query: { [k]: v } });
      const res = await serveSignals(args);
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ ok: false, reason: 'invalid_filter', filter: k });
      expect(readFacts).not.toHaveBeenCalled();
    },
  );

  it('200 : écho des filtres, available, environ 60 signaux', async () => {
    const res = await serveSignals(
      input({ query: { window: '24h', agent: 'onboardingOrchestrator' } }).args,
    );
    expect(res.status).toBe(200);
    expect(res.body.filters).toMatchObject({ window: '24h', agent: 'onboardingOrchestrator' });
    expect(res.body.available).toBeDefined();
    expect((res.body.signals as unknown[]).length).toBeGreaterThanOrEqual(50);
  });

  it('les faits sont gardés 30 s par instance', async () => {
    const { args, readFacts } = input();
    await serveSignals(args);
    await serveSignals({ ...args, now: new Date(args.now.getTime() + 10_000) });
    expect(readFacts).toHaveBeenCalledTimes(1);
    await serveSignals({ ...args, now: new Date(args.now.getTime() + 31_000) });
    expect(readFacts).toHaveBeenCalledTimes(2);
  });

  it('une lecture en échec rend 503 facts_unavailable', async () => {
    const { args } = input();
    const res = await serveSignals({
      ...args,
      repository: { readFacts: vi.fn().mockRejectedValue(new Error('x')) },
    });
    expect(res).toMatchObject({ status: 503, body: { ok: false, reason: 'facts_unavailable' } });
  });
});
