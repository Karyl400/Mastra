import { logger } from '../../../../shared/logger';
import { CHAIN_STOPPED_NOTICE, planIntentChain } from '../../domain/services/intent-chain';
import { admitStep, runStep } from './chain/chain-step';
import { postPlainMessage } from './chain/chain-result';
import type { AgentPipelineContext, SlackHandlerInternals } from './handler-internals';

export { postPlainMessage };

export async function runIntentChain(
  self: SlackHandlerInternals,
  ctx: Omit<AgentPipelineContext, 'progress'>,
): Promise<void> {
  const chain = ctx.forcedAgentId ? null : planIntentChain(ctx.text, ctx.history.at(-1)?.agentId);
  const steps = chain?.steps.length ? chain.steps : [{ text: ctx.text, agentId: '' }];
  if (steps.length > 1) {
    logger.info('Message à plusieurs demandes — enchaînement déterministe', {
      channel: ctx.channel,
      conversationId: ctx.conversationId,
      steps: steps.map((step) => step.agentId),
    });
  }
  for (const [index, step] of steps.entries()) {
    const text = await admitStep(self, ctx, steps, index);
    if (text === null) {
      return;
    }
    const outcome = await runStep(self, ctx, step, { text, index });
    if (outcome === 'blocked' && index < steps.length - 1) {
      await postPlainMessage(self, ctx.channel, ctx.threadTs, CHAIN_STOPPED_NOTICE);
      return;
    }
  }
}
