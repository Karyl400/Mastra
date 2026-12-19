import { CANCELLATION_KEPT_REPLY } from './cancellation-replies';
import { ABSENCE_KEPT_REPLY } from './absence/absence-replies';
import { RESCHEDULE_KEPT_REPLY } from './reschedule/reschedule-replies';

const KEPT: Readonly<Record<string, string>> = {
  cancel: CANCELLATION_KEPT_REPLY,
  reschedule: RESCHEDULE_KEPT_REPLY,
  followup: ABSENCE_KEPT_REPLY,
};

export function keptReplyFor(kind: string | null | undefined): string | undefined {
  return KEPT[kind ?? ''];
}
