import { logger } from '../../../../../shared/logger';
import { hasActingToolCall } from '../../../domain/services/claim-reconciliation';
import {
  PHANTOM_CONFIRMATION_NOTICE,
  detectPhantomConfirmation,
} from '../../../domain/services/claims/phantom-confirmation';

import { requalifyClaims } from '../claim-requalification';

export function requalifyTurn(
  input: { toolCalls: string[] | null; acted: boolean; answer: string; pendingExists: boolean },
  context: { agentId: string; channel: string; conversationId: string },
) {
  return { ...requalifyClaims(input, context), phantom: phantomConfirmationNotice(input, context) };
}

export function phantomConfirmationNotice(
  input: { toolCalls: string[] | null; acted: boolean; answer: string; pendingExists: boolean },
  context: { agentId: string; channel: string; conversationId: string },
): string | undefined {
  const { toolCalls, acted, answer, pendingExists } = input;
  if (context.agentId !== 'recruitmentAgent' || toolCalls === null || acted || pendingExists) {
    return undefined;
  }
  if (hasActingToolCall(toolCalls) || !detectPhantomConfirmation(answer)) {
    return undefined;
  }
  logger.error(
    'Agent asked for a « oui » while nothing is pending — response requalified',
    context,
  );
  return PHANTOM_CONFIRMATION_NOTICE;
}
