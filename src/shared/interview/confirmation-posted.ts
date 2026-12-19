import { readContextNote, writeContextNote } from '../request-context-values';

export const SLACK_CONFIRMATION_POSTED_KEY = 'slackConfirmationPosted';

export const CONFIRMATION_POSTED_LINE =
  'Relis le message juste en dessous, puis réponds « oui » ou « non ».';

export function writeConfirmationPosted(requestContext: unknown): void {
  writeContextNote(requestContext, SLACK_CONFIRMATION_POSTED_KEY, CONFIRMATION_POSTED_LINE);
}

export function readConfirmationPosted(requestContext: unknown): string | undefined {
  return readContextNote(requestContext, SLACK_CONFIRMATION_POSTED_KEY);
}
