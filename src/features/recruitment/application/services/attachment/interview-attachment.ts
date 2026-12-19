import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

export interface InterviewAttachment {
  readonly filename: string;
  readonly bytes: Uint8Array;
  readonly mimeType: string;
}

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.md': 'text/markdown',
};

type Env = Readonly<Record<string, string | undefined>>;

export function interviewAttachmentName(env: Env = process.env): string | null {
  const path = env.RECRUITMENT_ATTACHMENT_PATH?.trim();
  if (!path || !(extname(path).toLowerCase() in MIME_BY_EXTENSION)) {
    return null;
  }
  return basename(path);
}

export async function loadInterviewAttachment(
  env: Env = process.env,
): Promise<InterviewAttachment | null> {
  const filename = interviewAttachmentName(env);
  const path = env.RECRUITMENT_ATTACHMENT_PATH?.trim();
  if (!filename || !path) {
    return null;
  }
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const bytes = await readFile(path);
  return { filename, bytes, mimeType: MIME_BY_EXTENSION[extname(path).toLowerCase()] ?? '' };
}
