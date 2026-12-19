import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import { loadInterviewAttachment, type InterviewAttachment } from './interview-attachment';
import type { AttachmentLoader } from './attach-interview-document';

export type SlackFileAttachmentLoader = (
  fileId: string,
  name: string,
) => Promise<InterviewAttachment>;

export function chooseAttachment(
  slackFile: SlackFileAttachmentLoader | undefined,
): AttachmentLoader {
  return async (pending: PendingInterviewEmail) => {
    const { attachmentFileId: fileId, attachmentName: name } = pending;
    if (!fileId || !name) {
      return loadInterviewAttachment();
    }
    if (!slackFile) {
      throw new Error('slack_file_loader_missing');
    }
    return slackFile(fileId, name);
  };
}
