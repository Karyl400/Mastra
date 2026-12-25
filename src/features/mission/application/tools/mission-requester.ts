import { readSlackContext } from '../../../../shared/slack-request-context';

export interface MissionRequester {
  userId: string;
  channel: string;
  threadTs: string | null;
  accessLevel: string | undefined;
}

export function readRequester(request: unknown): MissionRequester | null {
  const slack = readSlackContext(request);
  if (!slack?.slackUserId || !slack.channel) {
    return null;
  }
  return {
    userId: slack.slackUserId,
    channel: slack.channel,
    threadTs: slack.threadTs ?? (slack.channel.startsWith('D') ? null : (slack.eventTs ?? null)),
    accessLevel: slack.accessLevel,
  };
}
