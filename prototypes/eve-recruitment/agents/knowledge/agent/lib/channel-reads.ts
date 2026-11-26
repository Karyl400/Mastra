import { resolveChannelName } from '../../../../vendor/src/features/knowledge/domain/services/channel-name-matching';
import { projectExcerpts } from '../../../../vendor/src/features/knowledge/domain/services/excerpt-budget';
import { channelsOf } from '../../../../shared/channels';
import type { Person } from '../../../../shared/people';

const NOT_READABLE =
  "Je ne trouve aucun canal de ce nom parmi ceux dont tu es membre. Ne dis pas s'il existe.";

export function listMyChannels(requester: Person): { channels: string[] } {
  return { channels: channelsOf(requester.id).map((channel) => channel.name) };
}

export function readChannel(requester: Person, wanted: string) {
  const mine = channelsOf(requester.id);
  const match = resolveChannelName(mine, wanted);
  if (!match || !('id' in match)) {
    const hint = match
      ? `Plusieurs canaux correspondent : ${match.ambiguous.join(', ')}.`
      : NOT_READABLE;
    return { status: 'not_found' as const, hint };
  }
  const channel = mine.find((candidate) => candidate.id === match.id)!;
  const { lines, coverage } = projectExcerpts(channel.messages);
  return {
    status: 'ok' as const,
    channel: channel.name,
    conversation: coverage ? `${coverage}\n${lines}` : lines,
  };
}
