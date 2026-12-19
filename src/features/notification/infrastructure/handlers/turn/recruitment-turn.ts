import type { ConversationTurn } from '../../../../conversation/domain/entities/conversation-turn';
import type { SlackHandlerInternals } from '../handler-internals';
import { resolveInterviewFeedback } from './interview-feedback';
import { resolvePendingEmail } from '../pending-email';

export async function resolveRecruitmentTurn(
  self: SlackHandlerInternals,
  input: {
    text: string;
    channel: string;
    threadTs: string | undefined;
    user: string | undefined;
    conversationId: string;
    history: readonly ConversationTurn[];
  },
): Promise<{ handled: boolean; reminder?: string }> {
  const pending = await resolvePendingEmail(self, input);
  if (pending.handled) {
    return pending;
  }
  return (await resolveInterviewFeedback(self, input)) ? { handled: true } : pending;
}
