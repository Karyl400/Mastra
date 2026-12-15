import { logger } from '../../../../shared/logger';
import { wrapAgentInput } from '../../../../shared/security/llm-guardrail';
import { sanitizeAgentOutput } from '../../../../shared/security/agent-output';
import { agentCallBounds } from '../../../../shared/llm/run-deadline';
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
import { readToolCallNames } from '../../domain/services/claim-reconciliation';
import type {
  AgentPipelineContext,
  AgentTurnState,
  SlackHandlerInternals,
  StepOutcome,
} from './handler-internals';
import { unwrapSanitizedInput } from './message-text';
import { buildMessages, loadPinnedFacts, turnRecorder } from './conversation-memory';
import { auditAgentRun, type ObservedTurn } from './agent-run-audit';
import { errorMessage } from '../../../../shared/errors';
import {
  logResponseShape,
  logSanitizerVerdicts,
  readCachedInputTokens,
  readInputTokens,
  readOutputTokens,
  readSteps,
  readToolResultsText,
} from './agent-run-logs';
import { callAgentModel } from './agent-model-call';
import { explainRoute } from '../../domain/services/agent-routing';
import { threadKey } from '../../../../shared/observability/thread-key';
import { countUngroundedEntities } from '../../../../shared/observability/ungrounded-entities';
import { requalifyClaims } from './claim-requalification';
import { composeAnswer } from './response-notices';
import { readServedModelId } from '../../../../shared/llm/served-by';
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
  const { text, user, history, progress } = ctx;

  const stickyAgentId = history.at(-1)?.agentId;
  const agentId = ctx.forcedAgentId ?? (await self.embeddingRouter.route(text, stickyAgentId));
  const explanation = explainRoute(text, stickyAgentId);
  state.route = explanation.agentId === agentId ? explanation : null;
  state.agentId = agentId;
  logger.info('Routing to agent', {
    agentId,
    stickyAgentId: stickyAgentId ?? null,
    sticky: Boolean(stickyAgentId) && agentId === stickyAgentId,
    historyTurns: history.length,
  });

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
type ResolvedAgent = NonNullable<Awaited<ReturnType<typeof routeAndResolve>>>;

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
  response: unknown,
  answer: string,
): ObservedTurn | undefined {
  try {
    return {
      route: state.route ?? null,
      threadKey: threadKey(ctx.conversationId),
      turn: state.turn ?? null,
      cachedInputTokens: readCachedInputTokens(response),
      ungrounded: countUngroundedEntities(answer, readToolResultsText(response)),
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
  response: unknown,
  answer: string,
  report: ServedReport,
): Promise<void> {
  const observed = observeTurn(ctx, state, response, answer);
  reportAgentTurn(self, {
    ...report,
    ...(observed ? { observed } : {}),
    user: ctx.user,
    channel: ctx.channel,
    conversationId: ctx.conversationId,
    steps: readSteps(response),
    inputTokens: readInputTokens(response),
    servedBy: readServedModelId(response),
    outputTokens: readOutputTokens(response),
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
    response: Awaited<ReturnType<ResolvedAgent['agent']['generate']>>;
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

  const answer = checkAnswerFacts(safeOutput.text, answerEvidence(response, evidence), {
    agentId,
    channel,
  });

  logResponseShape(shape, {
    agentId,
    channel,
    durationMs,
    steps: readSteps(response),
    length: answer.length,
  });

  const toolCalls = readToolCallNames(response);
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
    agent.generate(
      buildMessages(self, history, safeInput, {
        agentId,
        slackUserId: user,
        identity,
        pinnedFacts,
      }),
      {
        requestContext,
        ...agentCallBounds(ctx.deadline, Date.now()),
      },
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
