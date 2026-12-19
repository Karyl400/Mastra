import { logger } from '../../../../../shared/logger';
import { proposeFollowUp } from './absence-follow-up';
import { captureInterviewFeedback } from '../../../../recruitment/application/services/feedback/capture-interview-feedback';
import { lookupInterviewFeedback } from '../../../../recruitment/application/services/feedback/lookup-interview-feedback';
import { feedbackStoreOf } from '../../../../recruitment/domain/ports/interview-feedback.repository';
import { parseFeedbackLookup } from '../../../../recruitment/domain/services/feedback-lookup-request';
import { sayAndRemember } from '../conversation-memory';
import type { SlackHandlerInternals } from '../handler-internals';
import { evaluateAccess } from '../requester-identity';

interface FeedbackTurn {
  text: string;
  channel: string;
  threadTs: string | undefined;
  user: string | undefined;
  conversationId: string;
}

async function answerLookup(
  self: SlackHandlerInternals,
  input: FeedbackTurn & { user: string },
  archive: NonNullable<ReturnType<typeof feedbackStoreOf>>,
  name: string,
): Promise<void> {
  const seesEveryone = ['full', 'recruiter'].includes(
    (await evaluateAccess(self, input.user)) ?? '',
  );
  const reply = await lookupInterviewFeedback(
    { archive },
    { name, userId: input.user, seesEveryone },
  );
  await sayAndRemember(self, { ...input, remember: false }, reply);
}

async function captureReply(
  self: SlackHandlerInternals,
  input: FeedbackTurn & { user: string },
  store: NonNullable<ReturnType<typeof feedbackStoreOf>>,
): Promise<boolean> {
  const captured = await captureInterviewFeedback(
    { feedback: store, now: self.now },
    { userId: input.user, text: input.text },
  );
  if (captured.handled && captured.reply) {
    await sayAndRemember(self, { ...input, remember: false }, captured.reply);
  }
  if (captured.absentOf) {
    await proposeFollowUp(self, input, captured.absentOf);
  }
  return captured.handled;
}

async function settleFeedbackTurn(
  self: SlackHandlerInternals,
  input: FeedbackTurn & { user: string },
  store: NonNullable<ReturnType<typeof feedbackStoreOf>>,
): Promise<boolean> {
  const name = parseFeedbackLookup(input.text);
  if (!name) {
    return captureReply(self, input, store);
  }
  await answerLookup(self, input, store, name);
  return true;
}

export async function resolveInterviewFeedback(
  self: SlackHandlerInternals,
  input: FeedbackTurn,
): Promise<boolean> {
  const store = feedbackStoreOf(self.pendingEmailRepo);
  const { user } = input;
  if (!store || !user || !input.channel.startsWith('D')) {
    return false;
  }
  try {
    return await settleFeedbackTurn(self, { ...input, user }, store);
  } catch (error) {
    logger.error('Avis sur un entretien — traitement impossible', { error: String(error) });
    return false;
  }
}
