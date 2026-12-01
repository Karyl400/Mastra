import { extractText, getDocumentProxy } from 'unpdf';

import type { ExtractionResult } from '../../domain/ports/attachment-extractor';
import { MAX_PDF_PAGES } from '../../domain/services/attachment-policy';
import { normalizeExtractedText } from '../../domain/services/text-normalization';

export async function extractPdfText(
  bytes: Uint8Array,
  maxPages: number = MAX_PDF_PAGES,
): Promise<ExtractionResult> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    if (pdf.numPages > maxPages) {
      return { ok: false, reason: 'too_many_pages' };
    }
    const { text } = await extractText(pdf, { mergePages: true });
    const clean = normalizeExtractedText(text);
    return clean ? { ok: true, text: clean } : { ok: false, reason: 'no_text' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
