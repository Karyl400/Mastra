import { distressKind } from '../../../../shared/distress';
import { isOpinionReply } from '../../../../shared/interview/interview-opinion-reply';
import { isDirectMessageChannel } from '../ports/message-archive.repository';

export function archiveExclusion(message: { text: string; channelId: string }): string | null {
  if (distressKind(message.text) !== null) {
    return 'détresse';
  }
  const privateOpinion = isDirectMessageChannel(message.channelId) && isOpinionReply(message.text);
  return privateOpinion ? 'avis sur un entretien' : null;
}
