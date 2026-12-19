import { findActingReply } from '../../domain/services/deterministic-replies';
import { onboardingNudge } from '../../../onboarding/domain/services/onboarding-nudge';
import type { SlackHandlerInternals } from './handler-internals';
import { auditShortCircuit } from './short-circuit-audit';
import { admitTurn } from './attachment/admit-turn';
import type { SlackMessageEvent } from './slack-event.types';
import { buildMessageContext, runStaticReply } from './message-context';
import { resolveRecruitmentTurn } from './turn/recruitment-turn';
import { pendingOnboardingStep, shouldRememberTurn } from './onboarding-turn-state';
import { runErasure, runPinFact } from './acting-shortcuts';
import { runCancelReminder } from './reminder-cancellation';
import { runProfileForm } from './profile-form';
import { enforceAuthorization } from './requester-identity';
import { runIntentChain } from './intent-chain-runner';
import { runDeadline } from '../../../../shared/llm/run-deadline';

type MessageContext = NonNullable<Awaited<ReturnType<typeof buildMessageContext>>>;
type ActingReply = NonNullable<ReturnType<typeof findActingReply>>;

async function runActingShortcut(
  self: SlackHandlerInternals,
  acting: ActingReply,
  context: MessageContext,
  history: MessageContext['history'],
): Promise<void> {
  const { user, channel, text, threadTs, isDirectMessage, conversationId, requesterIdentity } =
    context;

  auditShortCircuit(self, {
    kind: acting.name,
    user,
    isDirectMessage,
    messageTs: context.event.ts,
  });

  switch (acting.action) {
    case 'erasure':
      return runErasure(self, { text, channel, threadTs, user, conversationId, isDirectMessage });
    case 'pin_fact':
      return runPinFact(self, { text, channel, threadTs, user });
    case 'profile_form':
      return runProfileForm(self, { channel, threadTs, isDirectMessage, conversationId, user });
    case 'cancel_reminder':
      return runCancelReminder(self, {
        text,
        channel,
        threadTs,
        conversationId,
        user,
        employeeId: (await requesterIdentity).employeeId,
        remember: shouldRememberTurn(history),
      });
  }
}

type ShortCircuitInput = Parameters<typeof findActingReply>[0];

async function settleEarly(
  self: SlackHandlerInternals,
  context: MessageContext,
  shortCircuitInput: ShortCircuitInput,
) {
  const { user, channel, text, threadTs, isDirectMessage, conversationId, requesterIdentity } =
    context;
  const { history } = context;

  if (
    await runStaticReply(self, {
      input: shortCircuitInput,
      history,
      channel,
      threadTs,
      conversationId,
      user,
    })
  ) {
    return { settled: true as const };
  }

  const pendingEmail = await resolveRecruitmentTurn(self, {
    text,
    channel,
    threadTs,
    user,
    conversationId,
    history,
  });
  if (pendingEmail.handled) {
    return { settled: true as const };
  }

  const pendingStep = pendingOnboardingStep(history, isDirectMessage);

  const advanced = await self.maybeAdvanceOnboarding({
    history,
    isDirectMessage,
    text,
    channel,
    threadTs,
    conversationId,
    user,
    employeeId: (await requesterIdentity).employeeId,
  });
  if (advanced) {
    return { settled: true as const };
  }

  return { settled: false as const, pendingEmail, pendingStep };
}

export async function handleMessage(
  self: SlackHandlerInternals,
  event: SlackMessageEvent,
): Promise<void> {
  const deadline = runDeadline(Date.now());
  const context = await buildMessageContext(self, event);
  if (!context) {
    return;
  }

  const {
    user,
    channel,
    text,
    threadTs,
    isDirectMessage,
    conversationId,
    requesterIdentity,
    history,
  } = context;

  const shortCircuitInput = {
    text,
    subtype: event.subtype,
    files: event.files,
    isDirectMessage,
    messageTs: event.ts,
  };
  const early = await settleEarly(self, context, shortCircuitInput);
  if (early.settled) {
    return;
  }
  const { pendingEmail, pendingStep } = early;

  const acting = findActingReply(shortCircuitInput);

  if (acting) {
    return runActingShortcut(self, acting, context, history);
  }

  const accessLevel = await enforceAuthorization(self, {
    user,
    channel,
    threadTs,
    isDirectMessage,
  });
  if (accessLevel === 'denied') {
    return;
  }

  const admitted = await admitTurn(self, context, accessLevel);
  if (!admitted) {
    return;
  }

  await runIntentChain(self, {
    event,
    text: admitted.text,
    forcedAgentId: admitted.forcedAgentId,
    channel,
    threadTs,
    user,
    conversationId,
    isDirectMessage,
    history,
    requesterIdentity,
    accessLevel,
    deadline,
    pendingEmailReminder: pendingEmail.reminder,
    onboardingReminder: onboardingNudge(pendingStep, event.ts),
  });
}
