import type { Mission, MissionOutcome } from '../../domain/entities/mission';
import type { MissionNotifier } from '../../domain/ports/mission-runner';
import { clip } from '../../domain/services/mission-labels';

export interface MissionSlackClient {
  postMessage(message: { channel: string; text: string; thread_ts?: string }): Promise<unknown>;
}

const RESULT_MAX_CHARS = 3500;

function messageFor(mission: Mission, outcome: MissionOutcome): string {
  const who = `<@${mission.requesterUserId}>`;
  if (outcome.status === 'succeeded') {
    return `${who} ta mission est terminée.\n\n${clip(outcome.result, RESULT_MAX_CHARS)}`;
  }
  if (outcome.status === 'failed') {
    return `${who} ta mission n’a pas abouti : ${outcome.error}`;
  }
  return `${who} ta mission est annulée.`;
}

export class SlackMissionNotifier implements MissionNotifier {
  constructor(private readonly client: MissionSlackClient) {}

  async deliver(mission: Mission, outcome: MissionOutcome): Promise<void> {
    await this.client.postMessage({
      channel: mission.channel,
      text: messageFor(mission, outcome),
      ...(mission.threadTs ? { thread_ts: mission.threadTs } : {}),
    });
  }
}
