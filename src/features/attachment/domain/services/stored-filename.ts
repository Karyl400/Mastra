import type { AttachmentKind } from './attachment-policy';

const EXTENSION: Record<AttachmentKind, string> = { pdf: 'pdf', docx: 'docx', markdown: 'md' };
const MAX_STEM = 60;

export function storedFilename(original: string, kind: AttachmentKind): string {
  const stem = original
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,8}$/, '')
    .split(/[^a-z0-9]/)
    .filter(Boolean)
    .join('-')
    .slice(0, MAX_STEM);
  return `${stem || 'document'}.${EXTENSION[kind]}`;
}
