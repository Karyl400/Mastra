import { logger } from '../../../../shared/logger';
import { wrapAgentInput } from '../../../../shared/security/llm-guardrail';
import { sanitizeAgentOutput } from '../../../../shared/security/agent-output';
import { agentRunBounds } from '../../../../shared/llm/run-deadline';
import {
  describeModelResponse,
  MODEL_TRUNCATED_NOTICE,
} from '../../../../shared/llm/model-response';
import {
  buildSlackRequestContext,
  readExcerptCoverage,
  readLoanDelivered,
  readStepBlocked,
} from '../../../../shared/slack-request-context';
import type { AgentRun } from '../../../../shared/agent-runtime';
import {
  registeredAgentSpec,
  runnerForRegisteredAgent,
} from '../../../../infrastructure/agent-runtimes/mastra/registered-agent';
import type {
  AgentPipelineContext,
  AgentTurnState,
  SlackHandlerInternals,
  StepOutcome,
} from './handler-internals';
import { unwrapSanitizedInput } from './message-text';
import { buildMessages, loadPinnedFacts, turnRecorder } from './conversation-memory';
import { chooseAgent } from './turn/agent-route-step';
import { auditAgentRun, type ObservedTurn } from './agent-run-audit';
import { errorMessage } from '../../../../shared/errors';
import { logResponseShape, logSanitizerVerdicts } from './agent-run-logs';
import { callAgentModel } from './agent-model-call';
import { threadKey } from '../../../../shared/observability/thread-key';
import { countUngroundedEntities } from '../../../../shared/observability/ungrounded-entities';
import { requalifyClaims } from './claim-requalification';
import { composeAnswer } from './response-notices';
import { measureTurn } from './agent-turn-timings';
import { reportAgentTurn } from './agent-turn-epilogue';
import { managerOnlyRefusal } from '../../domain/services/manager-only-agents';
import { answerEvidence, checkAnswerFacts, type EvidenceSources } from './answer-fact-check';

function tryGetAgent(self: SlackHandlerInternals, agentId: string) {
  try {
    return self.mastra.getAgent(agentId);
  } catch (error) {
    logger.error('Agent not found in the Mastra registry', { agentId, error });
    return undefined;
  }
}

async function routeAndResolve(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
) {
  const { user, progress } = ctx;

  const agentId = await chooseAgent(self, ctx, state);

  state.phase = 'resolve-agent';
  const agent = tryGetAgent(self, agentId);
  if (agent) {
    return { agentId, agent };
  }

  await progress.resolve(
    "Je n'arrive pas à traiter ta demande — c'est un problème de mon côté. Réessaie, et " +
      'si ça recommence, remonte-le.',
  );
  logger.error('Agent introuvable dans le registre Mastra', { agentId });
  auditAgentRun(self, {
    user,
    agentId,
    status: 'failure',
    errorMessage: 'agent_unresolved',
    details: { phase: state.phase, durationMs: Date.now() - state.startedAt },
  });
  return null;
}

type Remember = ReturnType<typeof turnRecorder>;

type ServedReport = Omit<
  Parameters<typeof reportAgentTurn>[1],
  | 'user'
  | 'channel'
  | 'conversationId'
  | 'steps'
  | 'inputTokens'
  | 'servedBy'
  | 'outputTokens'
  | 'timings'
  | 'observed'
>;

export function observeTurn(
  ctx: AgentPipelineContext,
  state: AgentTurnState,
  run: AgentRun,
  answer: string,
): ObservedTurn | undefined {
  try {
    return {
      route: state.route ?? null,
      decision: state.decision ?? null,
      threadKey: threadKey(ctx.conversationId),
      turn: state.turn ?? null,
      cachedInputTokens: run.usage?.cachedInputTokens ?? null,
      ungrounded: countUngroundedEntities(answer, run.toolResultsText ?? null),
      surface: ctx.isDirectMessage ? 'dm' : 'channel',
      accessLevel: ctx.accessLevel ?? null,
    };
  } catch (error) {
    logger.warn('Observation du tour indisponible — trace écrite sans elle', {
      error: errorMessage(error),
    });
    return undefined;
  }
}

async function reportServed(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
  run: AgentRun,
  answer: string,
  report: ServedReport,
): Promise<void> {
  const observed = observeTurn(ctx, state, run, answer);
  reportAgentTurn(self, {
    ...report,
    ...(observed ? { observed } : {}),
    user: ctx.user,
    channel: ctx.channel,
    conversationId: ctx.conversationId,
    steps: run.steps,
    inputTokens: run.usage?.inputTokens ?? null,
    servedBy: run.servedBy,
    outputTokens: run.usage?.outputTokens ?? null,
    timings: await measureTurn({
      eventTs: ctx.event.ts,
      postedAt: ctx.progress.postedAt,
      state,
      now: Date.now(),
    }),
  });
}

async function publishAnswer(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
  run: {
    agentId: string;
    response: AgentRun;
    requestContext: ReturnType<typeof buildSlackRequestContext>;
    remember: Remember;
    evidence: EvidenceSources;
  },
): Promise<StepOutcome> {
  const { text, channel, conversationId, progress, pendingEmailReminder, onboardingReminder } = ctx;
  const { agentId, response, requestContext, remember, evidence } = run;
  const durationMs = Date.now() - state.startedAt;

  state.phase = 'sanitize';
  const shape = describeModelResponse(response);
  const safeOutput = sanitizeAgentOutput(response.text);

  logSanitizerVerdicts(safeOutput, { agentId, channel });

  const proof = answerEvidence(response.traceEvidence, evidence);
  const answer = checkAnswerFacts(safeOutput.text, proof, { agentId, channel });

  logResponseShape(shape, {
    agentId,
    channel,
    durationMs,
    steps: response.steps,
    length: answer.length,
  });

  const toolCalls = response.toolCalls?.map((call) => call.name) ?? null;
  const acted = readLoanDelivered(requestContext) !== undefined;
  const { unsupportedClaim, deliveryPromise } = requalifyClaims(
    { toolCalls, acted, answer },
    { agentId, channel, conversationId },
  );

  await remember(self, {
    conversationId,
    role: 'assistant',
    content: answer,
    agentId,
    slackUserId: null,
  });

  state.phase = 'post';
  const excerptCoverage = readExcerptCoverage(requestContext);

  state.postStartedAt = Date.now();
  await progress.resolve(
    composeAnswer({
      answer,
      requestContext,
      text,
      agentId,
      unsupportedClaim,
      deliveryPromise,
      notes: [
        shape.truncated ? MODEL_TRUNCATED_NOTICE : undefined,
        excerptCoverage,
        pendingEmailReminder,
        onboardingReminder,
      ],
    }),
  );

  await reportServed(self, ctx, state, response, answer, {
    agentId,
    redacted: safeOutput.redacted.length,
    durationMs,
    toolCalls,
    unsupportedClaim,
    deliveryPromise,
    truncated: shape.truncated,
  });

  return readStepBlocked(requestContext) ? 'blocked' : 'served';
}

export async function runAgentTurn(
  self: SlackHandlerInternals,
  ctx: AgentPipelineContext,
  state: AgentTurnState,
): Promise<StepOutcome> {
  const { event, text, channel, threadTs, user, conversationId, history, requesterIdentity } = ctx;

  const resolved = await routeAndResolve(self, ctx, state);
  if (!resolved) {
    return 'blocked';
  }
  const { agentId, agent } = resolved;

  state.phase = 'wrap';
  const safeInput = wrapAgentInput(text);

  const remember = turnRecorder(history);

  await remember(self, {
    conversationId,
    role: 'user',
    content: unwrapSanitizedInput(safeInput, text),
    agentId,
    slackUserId: user ?? null,
  });

  const refusal = managerOnlyRefusal(agentId, ctx.accessLevel);
  if (refusal) {
    logger.info('Agent réservé au manager — refus sans appel de modèle', { agentId, channel });
    await remember(self, {
      conversationId,
      role: 'assistant',
      content: refusal,
      agentId,
      slackUserId: null,
    });
    await ctx.progress.resolve(refusal);
    return 'served';
  }

  state.phase = 'generate';
  const identity = await requesterIdentity;

  const pinnedFacts = await loadPinnedFacts(self, user);

  const requestContext = buildSlackRequestContext({
    channel,
    threadTs,
    eventTs: event.ts,
    slackUserId: user,
    employeeId: identity.employeeId ?? undefined,
    accessLevel: ctx.accessLevel,
  });

  const response = await callAgentModel(state, () =>
    runnerForRegisteredAgent(agent).run(
      registeredAgentSpec(agentId, agentRunBounds(ctx.deadline, Date.now())),
      buildMessages(self, history, safeInput, {
        agentId,
        slackUserId: user,
        identity,
        pinnedFacts,
      }),
      { request: requestContext },
    ),
  );

  return publishAnswer(self, ctx, state, {
    agentId,
    response,
    requestContext,
    remember,
    evidence: { userText: text, history, identityEmail: identity.email, pinnedFacts },
  });
}
