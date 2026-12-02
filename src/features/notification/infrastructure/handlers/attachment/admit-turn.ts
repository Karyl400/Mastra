import { DOCUMENT_READER_AGENT_ID } from '../../../../attachment/domain/services/attachment-policy';
import { prepareAttachmentTurn } from '../../../../attachment/application/services/attachment-turn';
import type { SlackAccessLevel } from '../../../../../shared/slack-request-context';
import type { MessageContext, SlackHandlerInternals } from '../handler-internals';
import { postPlainMessage } from '../intent-chain-runner';
import { chargeModelBudget, notifyRateLimited } from '../rate-limit-gate';
import { recordAndAudit } from '../short-circuit-audit';

export interface AdmittedTurn {
  readonly text: string;
  readonly forcedAgentId?: string;
}

async function readAttachedDocument(
  self: SlackHandlerInternals,
  context: MessageContext,
): Promise<AdmittedTurn | null> {
  const { event, text, channel, threadTs, conversationId, user } = context;
  const input = { files: event.files, text, ownerSlackUserId: user ?? 'unknown' };
  const turn = await prepareAttachmentTurn(
    { ...input, conversationKey: conversationId },
    self.attachmentTurn,
  );
  if (turn.action === 'reply') {
    await postPlainMessage(self, channel, threadTs, turn.reply);
    return null;
  }
  return turn.action === 'read'
    ? { text: turn.text, forcedAgentId: DOCUMENT_READER_AGENT_ID }
    : { text };
}

export async function admitTurn(
  self: SlackHandlerInternals,
  context: MessageContext,
  accessLevel: SlackAccessLevel | undefined,
): Promise<AdmittedTurn | null> {
  const { user, channel, text, isDirectMessage } = context;
  recordAndAudit(self, { user, channel, text, isDirectMessage, accessLevel });

  const admitted = await readAttachedDocument(self, context);
  if (!admitted) {
    return null;
  }
  if (!(await chargeModelBudget(self, user))) {
    await notifyRateLimited(self, channel, 'daily');
    return null;
  }
  return admitted;
}
