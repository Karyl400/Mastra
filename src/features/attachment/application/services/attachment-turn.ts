import { classifyFiles, type SlackFileInfo } from '../../domain/services/file-intake';
import { FILE_INGEST_REPLIES, FILE_REFUSAL_REPLIES } from '../../domain/services/intake-replies';
import type { IngestInput, IngestOutcome } from './ingest-types';

export type AttachmentTurnPort = (input: IngestInput) => Promise<IngestOutcome>;

export type AttachmentTurn =
  | { readonly action: 'none' }
  | { readonly action: 'reply'; readonly reply: string }
  | { readonly action: 'read'; readonly text: string };

export const DEFAULT_DOCUMENT_REQUEST = 'Que contient ce document ? Résume-le.';

export interface AttachmentTurnInput {
  readonly files: readonly SlackFileInfo[] | undefined;
  readonly text: string;
  readonly ownerSlackUserId: string;
  readonly conversationKey: string;
}

async function ingestAccepted(
  input: AttachmentTurnInput,
  file: SlackFileInfo,
  ingest: AttachmentTurnPort | null | undefined,
): Promise<AttachmentTurn> {
  if (!ingest) {
    return { action: 'reply', reply: FILE_INGEST_REPLIES.unavailable };
  }
  const { ownerSlackUserId, conversationKey } = input;
  const outcome = await ingest({ file, ownerSlackUserId, conversationKey });
  if (!outcome.ok) {
    return { action: 'reply', reply: FILE_INGEST_REPLIES[outcome.reason] };
  }
  return { action: 'read', text: input.text.trim() ? input.text : DEFAULT_DOCUMENT_REQUEST };
}

export async function prepareAttachmentTurn(
  input: AttachmentTurnInput,
  ingest: AttachmentTurnPort | null | undefined,
): Promise<AttachmentTurn> {
  const intake = classifyFiles(input.files);
  if (intake.verdict === 'none') {
    return { action: 'none' };
  }
  if (intake.verdict !== 'accepted') {
    return { action: 'reply', reply: FILE_REFUSAL_REPLIES[intake.verdict] };
  }
  return ingestAccepted(input, intake.file, ingest);
}
