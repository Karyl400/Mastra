import {
  CHAIN_NO_RESULT_NOTICE,
  CHAIN_OUT_OF_TIME_NOTICE,
} from '../../../domain/services/intent-chain';
import type { IntentStep } from '../../../domain/services/intent-chain';
import { hasTimeForAnotherStep } from '../../../../../shared/llm/run-deadline';
import { progressMarkerText } from '../../../domain/services/progress-marker';
import { startProgress } from '../../providers/slack-progress';
import { chargeModelBudget, notifyRateLimited } from '../rate-limit-gate';
import type { SlackHandlerInternals, StepOutcome } from '../handler-internals';
import { freshAnswerOf, postPlainMessage, withPreviousResult } from './chain-result';
import type { ChainContext } from './chain-result';

async function stopWith(
  self: SlackHandlerInternals,
  ctx: ChainContext,
  notice: string,
): Promise<null> {
  await postPlainMessage(self, ctx.channel, ctx.threadTs, notice);
  return null;
}

async function textWithResult(
  self: SlackHandlerInternals,
  ctx: ChainContext,
  steps: readonly IntentStep[],
  index: number,
): Promise<string | null> {
  const previous = await freshAnswerOf(self, ctx, steps[index - 1]);
  return previous === null
    ? stopWith(self, ctx, CHAIN_NO_RESULT_NOTICE)
    : withPreviousResult(steps[index].text, previous);
}

export async function admitStep(
  self: SlackHandlerInternals,
  ctx: ChainContext,
  steps: readonly IntentStep[],
  index: number,
): Promise<string | null> {
  if (index === 0) {
    return steps[0].text;
  }
  if (!hasTimeForAnotherStep(ctx.deadline, Date.now())) {
    return stopWith(self, ctx, CHAIN_OUT_OF_TIME_NOTICE);
  }
  if (!(await chargeModelBudget(self, ctx.user))) {
    await notifyRateLimited(self, ctx.channel, 'daily');
    return null;
  }
  return steps[index].usesPrevious ? textWithResult(self, ctx, steps, index) : steps[index].text;
}

export async function runStep(
  self: SlackHandlerInternals,
  ctx: ChainContext,
  step: { agentId: string },
  input: { text: string; index: number },
): Promise<StepOutcome> {
  const agentId =
    ctx.forcedAgentId ??
    (step.agentId || (await self.embeddingRouter.route(input.text, ctx.history.at(-1)?.agentId)));
  const progress = await startProgress(self.slack, {
    channel: ctx.channel,
    threadTs: ctx.threadTs,
    text: progressMarkerText(agentId, `${ctx.event.ts}:${input.index}`),
  });
  const reminders =
    input.index === 0 ? {} : { pendingEmailReminder: undefined, onboardingReminder: undefined };
  return self.runAgentPipeline({ ...ctx, text: input.text, progress, ...reminders });
}
