import { readsAsNo, readsAsYes } from '../../../../../shared/confirmation';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import { isPendingEmailStale } from '../confirm-pending-email';

export type PendingEmailVerdict = 'stale' | 'deferred' | 'cancel' | 'send' | 'unrelated';

export function pendingEmailVerdict(input: {
  readonly pending: PendingInterviewEmail;
  readonly text: string;
  readonly onboardingQuestionPending: boolean;
  readonly now: Date;
}): PendingEmailVerdict {
  const { pending, text, onboardingQuestionPending, now } = input;
  if (isPendingEmailStale(pending, now)) {
    return 'stale';
  }
  if (onboardingQuestionPending) {
    return 'deferred';
  }
  if (readsAsNo(text)) {
    return 'cancel';
  }
  return readsAsYes(text) ? 'send' : 'unrelated';
}

export function settlesPendingEmail(verdict: PendingEmailVerdict): boolean {
  return verdict === 'cancel' || verdict === 'send';
}
