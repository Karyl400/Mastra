import { describe, it, expect, beforeEach } from 'vitest';

import { makeGetChannelHistory as makeGetChannelHistorySpec } from '../../../src/features/knowledge/application/tools/get-channel-history';
import { InMemoryChannelHistoryAdapter } from '../../../src/features/knowledge/infrastructure/providers/in-memory-channel-history.adapter';
import { InMemoryDirectoryRepository } from '../../../src/features/directory/infrastructure/repositories/in-memory-directory.repository';
import { buildSlackRequestContext } from '../../../src/shared/slack-request-context';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';

const makeGetChannelHistory = (...args: Parameters<typeof makeGetChannelHistorySpec>) =>
  toMastraTool(makeGetChannelHistorySpec(...args));

const HR = 'U_HR';

describe('getChannelHistory sous Groq — un champ facultatif doit le rester', () => {
  let directory: InMemoryDirectoryRepository;
  let channels: InMemoryChannelHistoryAdapter;

  beforeEach(() => {
    directory = new InMemoryDirectoryRepository();
    channels = new InMemoryChannelHistoryAdapter();
    channels.setMembers('CMLKC4S5T', [HR]);
    channels.nameChannel('CMLKC4S5T', 'kisso-hq');
    channels.seed('CMLKC4S5T', [
      {
        authorId: HR,
        authorLabel: 'Karyl',
        text: 'On a décidé de livrer jeudi.',
        at: new Date(Date.now() - 30 * 60_000),
        isBot: false,
      },
    ]);
  });

  const tool = () => makeGetChannelHistory({ directory, channels });

  it('se soustrait aux couches de compatibilité strictes de Mastra', () => {
    expect((tool() as { strict?: boolean }).strict).toBe(false);
  });

  it('un nom posé dans le champ identifiant est résolu comme un nom', async () => {
    const result = (await tool().execute!(
      { channelId: 'kisso-hq' } as never,
      {
        requestContext: buildSlackRequestContext({ channel: 'D0X', slackUserId: HR }),
      } as never,
    )) as { found: boolean; conversation?: string };

    expect(result.found).toBe(true);
    expect(result.conversation).toContain('jeudi');
  });
});
