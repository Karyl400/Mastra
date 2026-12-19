export const TOOL_REASONS = [
  'already_prepared',
  'ambiguous',
  'bad_slots',
  'bot_not_in_channel',
  'channel_archived',
  'channel_not_found',
  'delivery_failed',
  'directory_unavailable',
  'document_not_found',
  'employee_not_found',
  'forbidden',
  'link_domain_not_allowed',
  'loop_detected',
  'missing_identifier',
  'missing_scope',
  'no_email',
  'no_match',
  'no_onboarding_progress',
  'no_requester',
  'no_slack_context',
  'not_authorized',
  'not_persisted',
  'not_resolvable',
  'partial_search',
  'placeholder_email',
  'post_failed',
  'unavailable',
] as const;

export type ToolReason = (typeof TOOL_REASONS)[number];

export function isToolReason(value: string): value is ToolReason {
  return (TOOL_REASONS as readonly string[]).includes(value);
}
