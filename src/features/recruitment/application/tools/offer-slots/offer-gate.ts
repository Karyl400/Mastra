import { canManageInterviews } from '../../../../../shared/interview/can-manage-interviews';
import {
  readSlackContext,
  writeAuthorizationNotice,
} from '../../../../../shared/slack-request-context';
import { checkInterviewLocation } from '../../../domain/services/interview-email';
import { REFUSED } from './offer-refusals';

type Request = Parameters<typeof canManageInterviews>[0];

export type OfferGate =
  | { readonly refusal: (typeof REFUSED)[keyof typeof REFUSED] }
  | { readonly channel: string; readonly userId: string; readonly eventTs: string | undefined };

export function gateOfferRequest(request: Request, location: string | undefined): OfferGate {
  if (!canManageInterviews(request)) {
    writeAuthorizationNotice(request, 'Seuls les recruteurs peuvent proposer des créneaux.');
    return { refusal: REFUSED.forbidden };
  }
  const slack = readSlackContext(request);
  if (!slack?.channel || !slack.slackUserId) {
    return { refusal: REFUSED.no_slack_context };
  }
  if (!checkInterviewLocation(location).ok) {
    return { refusal: REFUSED.link_domain_not_allowed };
  }
  return { channel: slack.channel, userId: slack.slackUserId, eventTs: slack.eventTs };
}
