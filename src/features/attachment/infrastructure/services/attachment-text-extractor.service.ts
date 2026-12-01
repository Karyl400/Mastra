import type {
  AttachmentTextExtractor,
  ExtractionResult,
} from '../../domain/ports/attachment-extractor';
import type { AttachmentKind } from '../../domain/services/attachment-policy';
import { normalizeExtractedText } from '../../domain/services/text-normalization';
import { extractDocxText } from './docx-text-extractor';
import { extractPdfText } from './pdf-text-extractor';

function extractMarkdown(bytes: Uint8Array): ExtractionResult {
  const clean = normalizeExtractedText(new TextDecoder('utf-8').decode(bytes));
  return clean ? { ok: true, text: clean } : { ok: false, reason: 'no_text' };
}

export class AttachmentTextExtractorService implements AttachmentTextExtractor {
  async extract(bytes: Uint8Array, kind: AttachmentKind): Promise<ExtractionResult> {
    if (kind === 'pdf') {
      return extractPdfText(bytes);
    }
    return kind === 'docx' ? extractDocxText(bytes) : extractMarkdown(bytes);
  }
}
