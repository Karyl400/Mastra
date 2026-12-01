import type { AttachmentKind } from './attachment-policy';

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const SNIFF_BYTES = 4096;

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return magic.every((value, index) => bytes[index] === value);
}

function isPlainUtf8(bytes: Uint8Array): boolean {
  if (bytes.subarray(0, SNIFF_BYTES).includes(0)) {
    return false;
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export function detectAttachmentKind(bytes: Uint8Array, filename: string): AttachmentKind | null {
  const name = filename.trim().toLowerCase();
  if (startsWith(bytes, PDF_MAGIC)) {
    return 'pdf';
  }
  if (startsWith(bytes, ZIP_MAGIC)) {
    return name.endsWith('.docx') ? 'docx' : null;
  }
  return name.endsWith('.md') && isPlainUtf8(bytes) ? 'markdown' : null;
}
