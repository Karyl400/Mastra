import { readContextNote, writeContextNote } from '../request-context-values';

export const SLACK_ATTACHED_FILE_KEY = 'slackAttachedFile';

export interface AttachedFile {
  readonly id: string;
  readonly name: string;
}

export function writeAttachedFile(requestContext: unknown, file: AttachedFile | undefined): void {
  if (file) {
    writeContextNote(requestContext, SLACK_ATTACHED_FILE_KEY, JSON.stringify(file));
  }
}

export function readAttachedFile(requestContext: unknown): AttachedFile | undefined {
  const raw = readContextNote(requestContext, SLACK_ATTACHED_FILE_KEY);
  if (!raw) {
    return undefined;
  }
  try {
    const { id, name } = JSON.parse(raw) as Partial<AttachedFile>;
    return typeof id === 'string' && id && typeof name === 'string' && name
      ? { id, name }
      : undefined;
  } catch {
    return undefined;
  }
}
