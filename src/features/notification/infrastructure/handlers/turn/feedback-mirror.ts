import { feedbackStoreOf } from '../../../../recruitment/domain/ports/interview-feedback.repository';
import { parseFeedbackLookup } from '../../../../recruitment/domain/services/feedback-lookup-request';
import { readFeedbackReply } from '../../../../recruitment/domain/services/feedback-opinion';
import { asksForUpcoming } from './upcoming-interviews';
import type { SlackHandlerInternals } from '../handler-internals';

export async function settlesInterviewFeedback(
  self: SlackHandlerInternals,
  event: { channel?: string; user?: string; text?: string },
): Promise<boolean> {
  if (asksForUpcoming(self, event)) {
    return true;
  }
  const store = feedbackStoreOf(self.pendingEmailRepo);
  const text = event.text ?? '';
  if (!store || !event.user || !event.channel?.startsWith('D')) {
    return false;
  }
  if (parseFeedbackLookup(text)) {
    return true;
  }
  const reading = readFeedbackReply(text);
  return reading.kind !== 'unrelated' && (await store.findAskedFor(event.user)) !== null;
}
