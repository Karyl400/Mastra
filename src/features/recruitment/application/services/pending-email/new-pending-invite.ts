import type { AttachedFile } from '../../../../../shared/interview/attached-file-note';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import type { InterviewInput } from '../../tools/schedule-interview-input';

interface PendingInviteInput {
  conversationId: string;
  createdAt: Date;
  data: InterviewInput;
  slack: { userId: string };
  schedule: { at: Date };
  replyTo: string | undefined;
  attachment: AttachedFile | undefined;
}

export function newPendingInvite(input: PendingInviteInput): PendingInterviewEmail {
  const { data, attachment, slack } = input;
  return {
    conversationId: input.conversationId,
    requesterUserId: slack.userId,
    to: data.candidateEmail,
    candidateName: data.candidateName ?? null,
    startsAt: input.schedule.at.toISOString(),
    position: data.position ?? null,
    location: data.location ?? null,
    replyTo: input.replyTo ?? null,
    reminder: data.reminder !== false,
    attachmentFileId: attachment?.id ?? null,
    attachmentName: attachment?.name ?? null,
    createdAt: input.createdAt,
  };
}
