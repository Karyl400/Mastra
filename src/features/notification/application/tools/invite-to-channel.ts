import { defineExternalWrite } from '../../../../shared/agent-runtime';
import { z } from 'zod';

import { ESCALATION_CONTACT } from '../../../../shared/escalation';
import { logger } from '../../../../shared/logger';
import { slackErrorCode } from '../../../../shared/slack/slack-error';
import { matchesName } from '../../../../shared/name-matching';
import {
  canPerformSideEffects,
  noRequesterRefusal,
} from '../../../../shared/slack-request-context';
import type {
  SlackChannel,
  SlackMember,
  SlackWorkspaceProvider,
} from '../../domain/ports/slack-workspace.port';

export type InviteToChannelDeps = Pick<
  SlackWorkspaceProvider,
  'listMembers' | 'listChannels' | 'getChannelMembers' | 'inviteToChannel'
>;

const REFUSALS = {
  forbidden: {
    status: 'refused',
    reason: 'forbidden',
    hint: `Seul ${ESCALATION_CONTACT} peut ajouter quelqu'un à un canal. Dis-le tel quel, en le nommant.`,
  },
  employee_not_found: {
    status: 'refused',
    reason: 'employee_not_found',
    hint: 'Personne ne porte ce nom dans le workspace. Demande le nom exact ou son email.',
  },
  ambiguous: {
    status: 'refused',
    reason: 'ambiguous',
    hint: 'Plusieurs personnes portent ce nom : demande le nom complet ou l’email, ne choisis pas.',
  },
  channel_not_found: {
    status: 'refused',
    reason: 'channel_not_found',
    hint: 'Aucun canal ne porte ce nom. Demande le nom exact du canal.',
  },
  bot_not_in_channel: {
    status: 'refused',
    reason: 'bot_not_in_channel',
    hint: "Je ne suis pas membre de ce canal : Slack ne me laisse pas y faire entrer quelqu'un. Dis-le tel quel.",
  },
  channel_archived: {
    status: 'refused',
    reason: 'channel_archived',
    hint: 'Ce canal est archivé : on ne peut plus y faire entrer personne.',
  },
  unavailable: {
    status: 'refused',
    reason: 'unavailable',
    hint: "Slack n'a pas accepté l'invitation pour le moment. Rien n'a été fait ; propose de réessayer.",
  },
} as const;

const inviteInput = z.object({
  person: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .describe('La personne à ajouter : son nom, son email ou sa mention <@U…>.'),
  channel: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .describe('Le canal : son nom (ex. engineering-chat) ou le jeton <#C…> écrit par la personne.'),
});

function insideToken(raw: string, open: string): string | null {
  if (!raw.startsWith(open) || !raw.endsWith('>')) {
    return null;
  }
  return (raw.slice(open.length, -1).split('|')[0] ?? '').trim();
}

function resolvePerson(
  members: readonly SlackMember[],
  query: string,
): { member: SlackMember } | { refused: 'employee_not_found' | 'ambiguous' } {
  const living = members.filter((m) => !m.isBot && !m.isDeleted && m.id !== 'USLACKBOT');
  const mentioned = insideToken(query, '<@');
  const lowered = query.toLowerCase();

  let candidates: SlackMember[];
  if (mentioned) {
    candidates = living.filter((m) => m.id === mentioned.toUpperCase());
  } else if (query.includes('@')) {
    candidates = living.filter((m) => m.email?.toLowerCase() === lowered);
  } else {
    candidates = living.filter((m) =>
      matchesName(query, [m.realName, m.displayName, `${m.firstName} ${m.lastName}`, m.name]),
    );
  }

  if (candidates.length === 0) {
    return { refused: 'employee_not_found' };
  }
  if (candidates.length > 1) {
    return { refused: 'ambiguous' };
  }
  return { member: candidates[0]! };
}

function resolveChannel(
  channels: readonly SlackChannel[],
  query: string,
): { channel: SlackChannel } | { refused: 'channel_not_found' | 'ambiguous' } {
  const tokenId = insideToken(query, '<#');
  const wanted = query.replace(/^#/, '').trim().toLowerCase().replace(/\s+/g, '-');
  const candidates = tokenId
    ? channels.filter((c) => c.id === tokenId.toUpperCase())
    : channels.filter((c) => c.name.toLowerCase() === wanted);

  if (candidates.length === 0) {
    return { refused: 'channel_not_found' };
  }
  if (candidates.length > 1) {
    return { refused: 'ambiguous' };
  }
  return { channel: candidates[0]! };
}

function refuse(reason: keyof typeof REFUSALS) {
  return REFUSALS[reason];
}

async function invite(
  deps: InviteToChannelDeps,
  channel: SlackChannel,
  member: SlackMember,
): Promise<'invited' | 'bot_not_in_channel' | 'channel_archived' | 'unavailable'> {
  try {
    await deps.inviteToChannel(channel.id, member.id);
    return 'invited';
  } catch (error) {
    const code = slackErrorCode(error) ?? String(error);
    logger.warn('Invitation à un canal refusée par Slack', { channelId: channel.id, code });
    if (code.includes('not_in_channel')) {
      return 'bot_not_in_channel';
    }
    if (code.includes('is_archived')) {
      return 'channel_archived';
    }
    return 'unavailable';
  }
}

export function makeInviteToChannel(deps: InviteToChannelDeps) {
  return defineExternalWrite('manager', {
    id: 'inviteToChannel',
    description:
      "Ajoute une personne du workspace à un canal Slack. Appelle-le toujours : c'est lui qui vérifie les droits du demandeur.",
    inputSchema: inviteInput,
    execute: async (data, ctx) => {
      const noRequester = noRequesterRefusal(ctx.request, 'inviteToChannel', {
        status: 'refused' as const,
      });
      if (noRequester) {
        return noRequester;
      }
      if (!canPerformSideEffects(ctx.request)) {
        logger.warn('Invitation à un canal refusée — demandeur non manager');
        return refuse('forbidden');
      }

      const person = resolvePerson(await deps.listMembers(), data.person);
      if ('refused' in person) {
        return refuse(person.refused);
      }
      const target = resolveChannel(await deps.listChannels(), data.channel);
      if ('refused' in target) {
        return refuse(target.refused === 'ambiguous' ? 'channel_not_found' : target.refused);
      }

      const summary = { person: person.member.realName, channel: `#${target.channel.name}` };

      const current = await deps.getChannelMembers(target.channel.id).catch((): string[] => []);
      if (current.includes(person.member.id)) {
        return { status: 'already_member' as const, ...summary };
      }

      const outcome = await invite(deps, target.channel, person.member);
      if (outcome !== 'invited') {
        return refuse(outcome);
      }
      logger.info('Personne ajoutée à un canal', {
        channelId: target.channel.id,
        userId: person.member.id,
      });
      return { status: 'invited' as const, ...summary };
    },
  });
}
