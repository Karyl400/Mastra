import { logger } from './logger';
import { RequestContext } from '@mastra/core/request-context';

import { nonEmptyString } from './request-context-values';

export {
  SLACK_EXCERPT_COVERAGE_KEY,
  writeExcerptCoverage,
  readExcerptCoverage,
  SLACK_LOAN_DELIVERED_KEY,
  writeLoanDelivered,
  readLoanDelivered,
  SLACK_DOCUMENT_RECIPIENT_KEY,
  writeDocumentRecipient,
  readDocumentRecipient,
  SLACK_AUTHZ_NOTICE_KEY,
  writeAuthorizationNotice,
  readAuthorizationNotice,
  SLACK_STEP_BLOCKED_KEY,
  writeStepBlocked,
  readStepBlocked,
  clearStepBlocked,
  SLACK_REMINDER_DELIVERY_KEY,
  writeReminderDelivery,
  readReminderDelivery,
} from './slack-context-notes';

export const SLACK_CHANNEL_KEY = 'slackChannel';
export const SLACK_THREAD_TS_KEY = 'slackThreadTs';
export const SLACK_USER_ID_KEY = 'slackUserId';
export const SLACK_EVENT_TS_KEY = 'slackEventTs';
export const SLACK_ACCESS_LEVEL_KEY = 'slackAccessLevel';
export const SLACK_EMPLOYEE_ID_KEY = 'slackEmployeeId';

export type SlackAccessLevel = 'denied' | 'readonly' | 'recruiter' | 'full';

const ACCESS_LEVELS: ReadonlySet<string> = new Set(['denied', 'readonly', 'recruiter', 'full']);

export interface SlackToolContext {
  channel: string;
  threadTs?: string;
  eventTs?: string;
  slackUserId?: string;
  employeeId?: string;
  accessLevel?: SlackAccessLevel;
}

export function buildSlackRequestContext(context: SlackToolContext): RequestContext {
  const entries: Array<readonly [string, unknown]> = [];

  const channel = nonEmptyString(context.channel);
  if (channel) {
    entries.push([SLACK_CHANNEL_KEY, channel]);
  }

  const threadTs = nonEmptyString(context.threadTs);
  if (threadTs) {
    entries.push([SLACK_THREAD_TS_KEY, threadTs]);
  }

  const eventTs = nonEmptyString(context.eventTs);
  if (eventTs) {
    entries.push([SLACK_EVENT_TS_KEY, eventTs]);
  }

  const slackUserId = nonEmptyString(context.slackUserId);
  if (slackUserId) {
    entries.push([SLACK_USER_ID_KEY, slackUserId]);
  }

  const employeeId = nonEmptyString(context.employeeId);
  if (employeeId) {
    entries.push([SLACK_EMPLOYEE_ID_KEY, employeeId]);
  }

  if (context.accessLevel) {
    entries.push([SLACK_ACCESS_LEVEL_KEY, context.accessLevel]);
  }

  return new RequestContext(entries);
}

function mayTouchRecord(requestContext: unknown, targetEmployeeId: string | undefined | null) {
  const context = readSlackContext(requestContext);
  if (!context) {
    return true;
  }

  const target = nonEmptyString(targetEmployeeId);
  if (target && context.employeeId && context.employeeId === target) {
    return true;
  }

  return context.accessLevel === 'full';
}

export const NO_REQUESTER_HINT =
  "Cette demande n'arrive pas d'une conversation Slack : aucun demandeur n'est identifié, donc aucun droit ne peut être vérifié. Dis-le simplement et n'essaie pas un autre outil.";

export function noRequesterRefusal<T extends object>(
  requestContext: unknown,
  toolName: string,
  shape: T,
): (T & { readonly reason: 'no_requester'; readonly hint: string }) | null {
  if (hasIdentifiedRequester(requestContext)) {
    return null;
  }
  logger.warn(`${toolName} refusé — aucun demandeur identifié`);
  return { ...shape, reason: 'no_requester' as const, hint: NO_REQUESTER_HINT };
}

export function hasIdentifiedRequester(requestContext: unknown): boolean {
  return Boolean(readSlackContext(requestContext)?.slackUserId);
}

export function mayHoldKeyFor(
  requestContext: unknown,
  targetEmployeeId: string | undefined | null,
): boolean {
  return mayTouchRecord(requestContext, targetEmployeeId);
}

export function canPerformSideEffects(
  requestContext: unknown,
  targetEmployeeId?: string | null,
): boolean {
  return mayTouchRecord(requestContext, targetEmployeeId);
}

export function mayReadOthersPrivateNotes(requestContext: unknown): boolean {
  return mayTouchRecord(requestContext, null);
}

export function canReadPersonRecord(
  requestContext: unknown,
  targetEmployeeId: string | undefined | null,
): boolean {
  return mayTouchRecord(requestContext, targetEmployeeId);
}

export function readSlackContext(requestContext: unknown): SlackToolContext | undefined {
  if (typeof requestContext !== 'object' || requestContext === null) {
    return undefined;
  }

  const get = (requestContext as { get?: unknown }).get;
  if (typeof get !== 'function') {
    return undefined;
  }

  try {
    const read = (key: string): unknown =>
      (get as (this: unknown, key: string) => unknown).call(requestContext, key);

    const channel = nonEmptyString(read(SLACK_CHANNEL_KEY));
    if (!channel) {
      return undefined;
    }

    const context: SlackToolContext = { channel };

    const threadTs = nonEmptyString(read(SLACK_THREAD_TS_KEY));
    if (threadTs) {
      context.threadTs = threadTs;
    }

    const eventTs = nonEmptyString(read(SLACK_EVENT_TS_KEY));
    if (eventTs) {
      context.eventTs = eventTs;
    }

    const slackUserId = nonEmptyString(read(SLACK_USER_ID_KEY));
    if (slackUserId) {
      context.slackUserId = slackUserId;
    }

    const employeeId = nonEmptyString(read(SLACK_EMPLOYEE_ID_KEY));
    if (employeeId) {
      context.employeeId = employeeId;
    }

    const accessLevel = nonEmptyString(read(SLACK_ACCESS_LEVEL_KEY));
    if (accessLevel && ACCESS_LEVELS.has(accessLevel)) {
      context.accessLevel = accessLevel as SlackAccessLevel;
    }

    return context;
  } catch {
    return undefined;
  }
}
