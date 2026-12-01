import mammoth from 'mammoth';

import type { ExtractionResult } from '../../domain/ports/attachment-extractor';
import {
  MAX_ARCHIVE_ENTRIES,
  MAX_ARCHIVE_UNCOMPRESSED_BYTES,
} from '../../domain/services/attachment-policy';
import { normalizeExtractedText } from '../../domain/services/text-normalization';
import { inspectZip } from '../../domain/services/zip-inspection';

const MAIN_DOCUMENT = 'word/document.xml';

export async function extractDocxText(bytes: Uint8Array): Promise<ExtractionResult> {
  const summary = inspectZip(bytes);
  if (
    !summary ||
    summary.entries > MAX_ARCHIVE_ENTRIES ||
    summary.uncompressedBytes > MAX_ARCHIVE_UNCOMPRESSED_BYTES
  ) {
    return { ok: false, reason: 'archive_unsafe' };
  }
  if (!summary.names.includes(MAIN_DOCUMENT)) {
    return { ok: false, reason: 'unreadable' };
  }
  try {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    const clean = normalizeExtractedText(value);
    return clean ? { ok: true, text: clean } : { ok: false, reason: 'no_text' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
