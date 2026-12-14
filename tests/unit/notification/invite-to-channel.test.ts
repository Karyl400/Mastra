import { describe, it, expect, beforeEach } from 'vitest';

import { makeInviteToChannel as makeInviteToChannelSpec } from '../../../src/features/notification/application/tools/invite-to-channel';
import type {
  SlackChannel,
  SlackMember,
} from '../../../src/features/notification/domain/ports/slack-workspace.port';
import { buildSlackRequestContext } from '../../../src/shared/slack-request-context';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';

const makeInviteToChannel = (...args: Parameters<typeof makeInviteToChannelSpec>) =>
  toMastraTool(makeInviteToChannelSpec(...args));

function member(id: string, realName: string, extra: Partial<SlackMember> = {}): SlackMember {
  const [firstName = '', lastName = ''] = realName.split(' ');
  return {
    id,
    name: realName.toLowerCase().replace(' ', '.'),
    realName,
    email: `${firstName.toLowerCase()}@kisso.com`,
    firstName,
    lastName,
    displayName: firstName,
    title: '',
    isBot: false,
    isAdmin: false,
    isRestricted: false,
    isUltraRestricted: false,
    isDeleted: false,
    teamId: 'T1',
    ...extra,
  };
}

const channel = (id: string, name: string): SlackChannel => ({
  id,
  name,
  isPrivate: false,
  memberCount: 3,
  topic: '',
  purpose: '',
});

class FakeWorkspace {
  members = [
    member('U_ALV', 'Alvira SOUZA'),
    member('U_RID', 'Ridwane NICO'),
    member('U_BOT', 'Marcel Bot', { isBot: true }),
    member('U_OLD', 'Ancien COMPTE', { isDeleted: true }),
  ];
  channels = [channel('C_ENG', 'engineering-chat'), channel('C_HQ', 'kisso-hq')];
  channelMembers: Record<string, string[]> = { C_ENG: ['U_RID'], C_HQ: [] };
  invites: Array<[string, string]> = [];
  failWith: string | null = null;

  async listMembers() {
    return this.members;
  }
  async listChannels() {
    return this.channels;
  }
  async getChannelMembers(id: string) {
    return this.channelMembers[id] ?? [];
  }
  async inviteToChannel(channelId: string, userId: string) {
    if (this.failWith) {
      throw Object.assign(new Error(`An API error occurred: ${this.failWith}`), {
        data: { error: this.failWith },
      });
    }
    this.invites.push([channelId, userId]);
    this.channelMembers[channelId] = [...(this.channelMembers[channelId] ?? []), userId];
  }
}

const manager = buildSlackRequestContext({
  channel: 'D1',
  slackUserId: 'U_MGR',
  accessLevel: 'full',
});
const employee = buildSlackRequestContext({
  channel: 'D2',
  slackUserId: 'U_EMP',
  accessLevel: 'readonly',
});

type Result = { status: string; reason?: string; person?: string; channel?: string };

describe('inviteToChannel — ajouter quelqu’un à un canal, réservé au manager', () => {
  let ws: FakeWorkspace;
  const run = (input: Record<string, unknown>, requestContext: unknown = manager) =>
    makeInviteToChannel(ws).execute!(
      input as never,
      { requestContext } as never,
    ) as Promise<Result>;

  beforeEach(() => {
    ws = new FakeWorkspace();
  });

  it('le manager ajoute une personne nommée à un canal nommé', async () => {
    const result = await run({ person: 'Alvira', channel: '#engineering-chat' });
    expect(result).toMatchObject({
      status: 'invited',
      person: 'Alvira SOUZA',
      channel: '#engineering-chat',
    });
    expect(ws.invites).toEqual([['C_ENG', 'U_ALV']]);
  });

  it('un non-manager est refusé AVANT toute lecture — pas d’oracle sur l’annuaire', async () => {
    let read = false;
    ws.listMembers = async () => {
      read = true;
      return ws.members;
    };
    const result = await run({ person: 'Alvira', channel: 'engineering-chat' }, employee);
    expect(result).toMatchObject({ status: 'refused', reason: 'forbidden' });
    expect(read).toBe(false);
    expect(ws.invites).toEqual([]);
  });

  it('hors Slack : aucun demandeur, aucun droit', async () => {
    const result = await run({ person: 'Alvira', channel: 'kisso-hq' }, null);
    expect(result.reason).toBe('no_requester');
  });

  it('jetons Slack <@U…> et <#C…|nom> acceptés', async () => {
    const result = await run({ person: '<@U_ALV>', channel: '<#C_HQ|kisso-hq>' });
    expect(result.status).toBe('invited');
    expect(ws.invites).toEqual([['C_HQ', 'U_ALV']]);
  });

  it('déjà membre : dit tel quel, aucun appel d’invitation', async () => {
    const result = await run({ person: 'Ridwane', channel: 'engineering-chat' });
    expect(result.status).toBe('already_member');
    expect(ws.invites).toEqual([]);
  });

  it('deux appels de suite : un seul effet — l’idempotence vient de l’état relu', async () => {
    const first = await run({ person: 'Alvira', channel: 'kisso-hq' });
    const second = await run({ person: 'Alvira', channel: 'kisso-hq' });
    expect([first.status, second.status]).toEqual(['invited', 'already_member']);
    expect(ws.invites).toEqual([['C_HQ', 'U_ALV']]);
  });

  it('ambiguïté sur la personne : aucun identifiant ne sort, rien n’est fait', async () => {
    ws.members.push(member('U_ALV2', 'Alvira KOFFI'));
    const result = await run({ person: 'Alvira', channel: 'engineering-chat' });
    expect(result).toMatchObject({ status: 'refused', reason: 'ambiguous' });
    expect(JSON.stringify(result)).not.toContain('U_ALV');
    expect(ws.invites).toEqual([]);
  });

  it('personne inconnue, compte désactivé ou bot : introuvables', async () => {
    for (const person of ['Jean Inconnu', 'Ancien COMPTE', 'Marcel Bot']) {
      const result = await run({ person, channel: 'engineering-chat' });
      expect(result.reason, person).toBe('employee_not_found');
    }
  });

  it('canal inconnu, bot absent du canal, canal archivé : chacun son motif', async () => {
    expect((await run({ person: 'Alvira', channel: 'direction' })).reason).toBe(
      'channel_not_found',
    );
    ws.failWith = 'not_in_channel';
    expect((await run({ person: 'Alvira', channel: 'kisso-hq' })).reason).toBe(
      'bot_not_in_channel',
    );
    ws.failWith = 'is_archived';
    expect((await run({ person: 'Alvira', channel: 'kisso-hq' })).reason).toBe('channel_archived');
    ws.failWith = 'ratelimited';
    expect((await run({ person: 'Alvira', channel: 'kisso-hq' })).reason).toBe('unavailable');
  });
});
