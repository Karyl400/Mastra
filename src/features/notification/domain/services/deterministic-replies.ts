import { GREETING_REPLIES, GREETING_REPLY, isBareGreeting } from '../../../../shared/greeting';
import {
  DISTRESS_REPLY,
  detectsDistress,
  distressLanguage,
  distressReplyFor,
} from '../../../../shared/distress';
import { requestsErasure } from '../../../../shared/forget';
import { extractPinnedFact } from '../../../../shared/pin-fact';
import { requestsProfileForm } from '../../../../shared/profile-request';
import { requestsReminderCancellation } from '../../../../shared/cancel-reminder';
import { claimsProfileDone } from '../../../../shared/profile-done';
import {
  CONTENT_FREE_REPLIES,
  CONTENT_FREE_REPLY,
  TOO_LONG_REPLIES,
  TOO_LONG_REPLY,
  hasNoTextualContent,
} from '../../../../shared/message-shape';
import { pickVariant } from '../../../../shared/reply-variants';
import { REFERS_BACK_REPLY, TOO_MANY_INTENTS_REPLY, planIntentChain } from './intent-chain';
import {
  FILE_ATTACHMENT_REPLY,
  fileRefusalReply,
  isAcceptedUpload,
} from '../../../attachment/domain/services/intake-replies';
import { MAX_USER_INPUT_LENGTH } from '../../../../shared/security/llm-guardrail';

export const FILE_SHARE_SUBTYPE = 'file_share';

export interface DeterministicReplyInput {
  readonly text: string;
  readonly subtype?: string;
  readonly files?: Parameters<typeof isAcceptedUpload>[0];
  readonly messageTs?: string;
  readonly isDirectMessage?: boolean;
}

export interface DeterministicReply {
  readonly name: string;
  readonly matches: (input: DeterministicReplyInput) => boolean;
  readonly reply: string | null;
  readonly resolveReply?: (input: DeterministicReplyInput) => string;
  readonly variants?: readonly string[];
  readonly remembersTurn?: boolean;
  readonly action?: 'erasure' | 'pin_fact' | 'profile_form' | 'profile_done' | 'cancel_reminder';
  readonly logFields?: (input: DeterministicReplyInput) => Record<string, unknown>;
}

export const DETERMINISTIC_REPLIES: readonly DeterministicReply[] = [
  {
    name: 'distress',
    matches: ({ text }) => detectsDistress(text),
    reply: DISTRESS_REPLY,
    resolveReply: ({ text }) => distressReplyFor(text),
    logFields: ({ text, isDirectMessage }) => ({
      isDirectMessage,
      textLength: text.length,
      distressLanguage: distressLanguage(text),
    }),
  },
  {
    name: 'bare_greeting',
    matches: ({ text }) => isBareGreeting(text),
    reply: GREETING_REPLY,
    variants: GREETING_REPLIES,
    remembersTurn: true,
  },
  {
    name: 'file_attachment',
    matches: ({ subtype, files }) => subtype === FILE_SHARE_SUBTYPE && !isAcceptedUpload(files),
    reply: FILE_ATTACHMENT_REPLY,
    resolveReply: fileRefusalReply,
  },
  {
    name: 'no_textual_content',
    matches: ({ text, files }) => hasNoTextualContent(text) && !isAcceptedUpload(files),
    reply: CONTENT_FREE_REPLY,
    variants: CONTENT_FREE_REPLIES,
  },
  {
    name: 'over_length',
    matches: ({ text }) => text.length > MAX_USER_INPUT_LENGTH,
    reply: TOO_LONG_REPLY,
    variants: TOO_LONG_REPLIES,
    logFields: ({ text }) => ({ textLength: text.length }),
  },
  {
    name: 'too_many_intents',
    matches: ({ text }) => planIntentChain(text)?.refused === 'too_many_intents',
    reply: TOO_MANY_INTENTS_REPLY,
  },
  {
    name: 'chain_refers_back',
    matches: ({ text }) => planIntentChain(text)?.refused === 'refers_back',
    reply: REFERS_BACK_REPLY,
  },
  {
    name: 'profile_done',
    matches: ({ text, isDirectMessage }) => isDirectMessage === true && claimsProfileDone(text),
    reply: null,
    action: 'profile_done',
  },
  {
    name: 'erasure_request',
    matches: ({ text }) => requestsErasure(text),
    reply: null,
    action: 'erasure',
  },
  {
    name: 'pin_fact',
    matches: ({ text }) => extractPinnedFact(text) !== null,
    reply: null,
    action: 'pin_fact',
  },
  {
    name: 'profile_form_request',
    matches: ({ text }) => requestsProfileForm(text),
    reply: null,
    action: 'profile_form',
  },
  {
    name: 'cancel_reminder',
    matches: ({ text }) => requestsReminderCancellation(text) !== null,
    reply: null,
    action: 'cancel_reminder',
  },
];

export function isAnsweredWithoutModel(input: DeterministicReplyInput): boolean {
  return DETERMINISTIC_REPLIES.some((entry) => entry.matches(input));
}

export function findStaticReply(input: DeterministicReplyInput): DeterministicReply | undefined {
  return DETERMINISTIC_REPLIES.find((entry) => entry.reply !== null && entry.matches(input));
}

export function replyFor(entry: DeterministicReply, input: DeterministicReplyInput): string | null {
  if (entry.reply === null) {
    return null;
  }
  if (entry.resolveReply) {
    return entry.resolveReply(input);
  }
  return entry.variants ? pickVariant(entry.variants, input.messageTs) : entry.reply;
}

export function findActingReply(input: DeterministicReplyInput): DeterministicReply | undefined {
  return DETERMINISTIC_REPLIES.find((entry) => entry.action !== undefined && entry.matches(input));
}
