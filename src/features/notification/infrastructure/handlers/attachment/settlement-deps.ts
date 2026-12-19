import type { PendingInterviewEmailRepository } from '../../../../recruitment/domain/ports/pending-email.repository';
import { sentStoreOf } from '../../../../recruitment/domain/ports/sent-interview.repository';
import type { SlackHandlerInternals } from '../handler-internals';
import { makeSlackFileLoader } from './slack-interview-attachment';

export function settlementDeps(
  self: SlackHandlerInternals,
  repo: PendingInterviewEmailRepository,
  sendEmail: NonNullable<SlackHandlerInternals['sendEmail']>,
) {
  return {
    pending: repo,
    sendEmail,
    sent: sentStoreOf(repo),
    slackFile: makeSlackFileLoader(self.slack, self.slack.token ?? ''),
    now: self.now,
  };
}
