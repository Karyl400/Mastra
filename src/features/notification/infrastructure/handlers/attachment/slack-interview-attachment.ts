import type { WebClient } from '../../providers/outbound/clean-web-client';
import type { InterviewAttachment } from '../../../../recruitment/application/services/attachment/interview-attachment';
import { detectAttachmentKind } from '../../../../attachment/domain/services/content-signature';
import { downloadSlackFile } from '../../../../attachment/infrastructure/services/slack-file-downloader';

const MIME_BY_KIND = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  markdown: 'text/markdown',
} as const;

export type SlackFileLoader = (fileId: string, name: string) => Promise<InterviewAttachment>;

async function locate(client: WebClient, fileId: string): Promise<string> {
  const info = await client.files.info({ file: fileId });
  const url = info.file?.url_private_download ?? info.file?.url_private;
  if (!url) {
    throw new Error('slack_file_without_url');
  }
  return url;
}

export function makeSlackFileLoader(client: WebClient, token: string): SlackFileLoader {
  return async (fileId, name) => {
    const downloaded = await downloadSlackFile(await locate(client, fileId), token);
    if (!downloaded.ok) {
      throw new Error(`slack_file_${downloaded.reason}`);
    }
    const kind = detectAttachmentKind(downloaded.bytes, name);
    if (!kind) {
      throw new Error('slack_file_wrong_type');
    }
    return { filename: name, bytes: downloaded.bytes, mimeType: MIME_BY_KIND[kind] };
  };
}
