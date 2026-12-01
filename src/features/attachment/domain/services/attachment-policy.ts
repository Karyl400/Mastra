export const ACCEPTED_KINDS = ['pdf', 'docx', 'markdown'] as const;

export type AttachmentKind = (typeof ACCEPTED_KINDS)[number];

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const MAX_TEXT_CHARS = 60_000;

export const CHUNK_CHARS = 6_000;

export const ATTACHMENT_TEXT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function expiryOf(createdAt: Date): Date {
  return new Date(createdAt.getTime() + ATTACHMENT_TEXT_TTL_MS);
}
