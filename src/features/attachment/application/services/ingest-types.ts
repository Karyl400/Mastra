import type { AttachmentTextExtractor } from '../../domain/ports/attachment-extractor';
import type { AttachmentTextRepository } from '../../domain/ports/attachment-text.repository';
import type { AttachmentKind } from '../../domain/services/attachment-policy';
import type { SlackFileInfo } from '../../domain/services/file-intake';
import type { FileIngestFailure } from '../../domain/services/intake-replies';
import type { PassageIndexDeps } from './index-passages';

export interface IngestInput {
  readonly file: SlackFileInfo;
  readonly ownerSlackUserId: string;
  readonly conversationKey: string;
}

export interface IngestDeps {
  readonly download: (
    url: string,
  ) => Promise<
    | { readonly ok: true; readonly bytes: Uint8Array }
    | { readonly ok: false; readonly reason: 'download_failed' | 'missing_scope' }
  >;
  readonly extractor: AttachmentTextExtractor;
  readonly repository: AttachmentTextRepository;
  readonly index?: PassageIndexDeps;
  readonly now?: () => Date;
}

export type IngestOutcome =
  | { readonly ok: true; readonly kind: AttachmentKind; readonly truncated: boolean }
  | { readonly ok: false; readonly reason: FileIngestFailure };
