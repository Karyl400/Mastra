import { CHUNK_CHARS, MAX_TEXT_CHARS } from './attachment-policy';

const BOUNDARY_WINDOW = 0.2;

function cutPoint(text: string, start: number, size: number): number {
  const end = Math.min(start + size, text.length);
  if (end === text.length) {
    return end;
  }
  const floor = end - Math.floor(size * BOUNDARY_WINDOW);
  const slice = text.slice(floor, end);
  const boundary = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));
  return boundary > 0 ? floor + boundary + 1 : end;
}

export function splitIntoParts(text: string, size: number = CHUNK_CHARS): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = cutPoint(text, start, size);
    parts.push(text.slice(start, end));
    start = end;
  }
  return parts;
}

export function capForStorage(text: string): { text: string; truncated: boolean } {
  return text.length > MAX_TEXT_CHARS
    ? { text: text.slice(0, MAX_TEXT_CHARS), truncated: true }
    : { text, truncated: false };
}
