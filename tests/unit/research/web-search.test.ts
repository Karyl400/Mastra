import { describe, expect, it, vi } from 'vitest';

import { prepareWebQuery } from '../../../src/features/research/domain/services/web-query';
import {
  assertOnlyResearchTools,
  mayUseWebSearch,
} from '../../../src/features/research/domain/services/web-search-policy';
import { createWebSearchQuota } from '../../../src/features/research/application/services/web-search-quota';
import { makeSearchWeb } from '../../../src/features/research/application/tools/search-web';
import { SearxngAdapter } from '../../../src/features/research/infrastructure/providers/searxng.adapter';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';
import { buildSlackRequestContext } from '../../../src/shared/slack-request-context';

const RESULTS = [
  { title: 'Droit du travail', url: 'https://exemple.org/a', snippet: 'Préavis de deux mois.' },
];

function setup(level: 'full' | 'recruiter' | 'readonly', results = RESULTS) {
  const provider = { search: vi.fn(async () => results) };
  const audit = vi.fn();
  const tool = toMastraTool(makeSearchWeb({ provider, quota: createWebSearchQuota(2), audit }));
  const requestContext = buildSlackRequestContext({
    channel: 'D1',
    slackUserId: 'U1',
    accessLevel: level,
  });
  const run = (query: string) =>
    (tool as unknown as { execute: (i: unknown, c: unknown) => Promise<any> }).execute(
      { query },
      { requestContext },
    );
  return { provider, audit, run };
}

describe('prepareWebQuery', () => {
  it('retire emails, liens, mentions et numéros avant tout envoi', () => {
    const query = prepareWebQuery(
      'durée préavis pour jean@exemple.com <@U12345ABC> https://x.io/y +229 97 00 00 00',
    );
    expect(query?.text).toBe('durée préavis pour');
    expect(query?.redactions).toBe(4);
  });

  it('refuse une requête qui ne contient que du privé', () => {
    expect(prepareWebQuery('jean@exemple.com')).toBeNull();
    expect(prepareWebQuery('12')).toBeNull();
  });

  it('borne la longueur', () => {
    expect(prepareWebQuery('mot '.repeat(100))?.text.length).toBeLessThanOrEqual(120);
  });
});

describe('droits et quota', () => {
  it('réserve aux niveaux full et recruiter', () => {
    expect(mayUseWebSearch('full')).toBe(true);
    expect(mayUseWebSearch('recruiter')).toBe(true);
    expect(mayUseWebSearch('readonly')).toBe(false);
    expect(mayUseWebSearch(undefined)).toBe(false);
  });

  it('refuse un autre outil sur l’agent de recherche', () => {
    expect(() => assertOnlyResearchTools(['searchWeb'])).not.toThrow();
    expect(() => assertOnlyResearchTools(['searchWeb', 'sendNotification'])).toThrow(
      /sendNotification/,
    );
  });
});

describe('searchWeb', () => {
  it('rend les résultats sous la bannière non fiable pour un recruteur', async () => {
    const { run, audit } = setup('recruiter');
    const out = await run('préavis démission');
    expect(out.found).toBe(true);
    expect(out.content).toContain('UNTRUSTED EXTERNAL DATA');
    expect(out.content).toContain('https://exemple.org/a');
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'U1', domainsOnly: ['exemple.org'] }),
    );
  });

  it('refuse sans appeler le moteur pour un niveau readonly', async () => {
    const { run, provider } = setup('readonly');
    expect((await run('préavis démission')).reason).toBe('not_allowed');
    expect(provider.search).not.toHaveBeenCalled();
  });

  it('applique le quota journalier', async () => {
    const { run } = setup('full');
    await run('premier essai');
    await run('deuxième essai');
    expect((await run('troisième essai')).reason).toBe('quota_reached');
  });

  it('n’envoie jamais l’email au moteur', async () => {
    const { run, provider } = setup('full');
    await run('salaire moyen dev jean@exemple.com');
    expect(provider.search).toHaveBeenCalledWith('salaire moyen dev', 5);
  });

  it('dégrade proprement si le moteur échoue', async () => {
    const { run, provider } = setup('full');
    provider.search.mockRejectedValueOnce(new Error('boom'));
    expect((await run('préavis démission')).reason).toBe('provider_failed');
  });
});

describe('SearxngAdapter', () => {
  it('lit le JSON, écarte les URL non http et borne le nombre', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              { title: 'a', url: 'https://a.org', content: 'x' },
              { title: 'b', url: 'javascript:alert(1)', content: 'y' },
              { title: 'c', url: 'https://c.org', content: 'z' },
            ],
          }),
        ),
    ) as unknown as typeof fetch;
    const adapter = new SearxngAdapter('http://searx.local:8080', fetchImpl);
    const out = await adapter.search('test', 1);
    expect(out).toEqual([{ title: 'a', url: 'https://a.org', snippet: 'x' }]);
    const called = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as URL;
    expect(called.searchParams.get('format')).toBe('json');
    expect(called.searchParams.get('q')).toBe('test');
  });

  it('lève sur une réponse non 2xx', async () => {
    const fetchImpl = vi.fn(
      async () => new Response('', { status: 503 }),
    ) as unknown as typeof fetch;
    await expect(new SearxngAdapter('http://s', fetchImpl).search('x y', 3)).rejects.toThrow(/503/);
  });
});
