import type { AttachmentKind } from '../services/attachment-policy';

export type ExtractionFailure = 'no_text' | 'unreadable' | 'too_many_pages' | 'archive_unsafe';

export type ExtractionResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: ExtractionFailure };

export interface AttachmentTextExtractor {
  extract(bytes: Uint8Array, kind: AttachmentKind): Promise<ExtractionResult>;
}
