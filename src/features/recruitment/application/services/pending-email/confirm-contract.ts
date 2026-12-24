import type { EmailBody } from '../../../../notification/domain/services/email-body';
import type { InterviewAttachment } from '../attachment/interview-attachment';
import type { AttachmentLoader } from '../attachment/attach-interview-document';
import type { InterviewCalendar } from '../calendar/google-calendar';
import type { InterviewCalendarEditor } from '../calendar/google-calendar-editor';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';

export interface ConfirmPendingEmailDeps {
  readonly pending: {
    find(conversationId: string): Promise<PendingInterviewEmail | null>;
    save(pending: PendingInterviewEmail): Promise<void>;
    clear(conversationId: string): Promise<number>;
  };
  readonly sendEmail: (
    to: string,
    subject: string,
    body: EmailBody,
    attachments?: InterviewAttachment[],
  ) => Promise<unknown>;
  readonly attachment?: AttachmentLoader;
  readonly calendar?: InterviewCalendar;
  readonly calendarEditor?: InterviewCalendarEditor;
  readonly now?: () => Date;
}

export type ConfirmOutcome =
  | { readonly kind: 'sent'; readonly reply: string; readonly calendarEventId?: string }
  | { readonly kind: 'cancelled'; readonly reply: string }
  | { readonly kind: 'not_yours'; readonly reply: string }
  | { readonly kind: 'expired'; readonly reply: string }
  | { readonly kind: 'failed'; readonly reply: string }
  | { readonly kind: 'already_settled'; readonly reply: string };

export const SEND_FAILED_REPLY =
  'Je n’ai pas réussi à envoyer cet email — rien n’est parti. Réessaie dans un instant en me redisant « oui ».';

export function expiredReply(): string {
  return 'Cette date n’est plus valide, donc rien n’est parti. Redemande-moi l’invitation avec une nouvelle date.';
}
