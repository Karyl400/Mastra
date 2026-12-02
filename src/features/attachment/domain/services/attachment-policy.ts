export const DOCUMENT_READER_AGENT_ID = 'documentReaderAgent';

export const ACCEPTED_KINDS = ['pdf', 'docx', 'markdown'] as const;

export type AttachmentKind = (typeof ACCEPTED_KINDS)[number];

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const MAX_TEXT_CHARS = 60_000;

export const CHUNK_CHARS = 6_000;

export const MAX_PDF_PAGES = 100;

export const MAX_ARCHIVE_ENTRIES = 2_000;

export const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;

export const ATTACHMENT_TEXT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function expiryOf(createdAt: Date): Date {
  return new Date(createdAt.getTime() + ATTACHMENT_TEXT_TTL_MS);
}
