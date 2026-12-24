import { CHUNK_CHARS } from './attachment-policy';
import { splitIntoParts } from './text-parts';

export interface DocumentChunk {
  readonly ordinal: number;
  readonly section: string;
  readonly text: string;
  readonly indexed: string;
}

const MARKDOWN_HEADING = /^#{1,6}\s(.*)$/;
const NUMBERED_PREFIX = /^\d[\d.]{0,11}[.)]?\s/;
const HAS_UPPERCASE = /\p{Lu}/u;
const MAX_HEADING_CHARS = 70;
const FIRST_SECTION = 'Début';

function headingOf(line: string): string | null {
  const trimmed = line.trim();
  const markdown = MARKDOWN_HEADING.exec(trimmed);
  if (markdown) {
    return markdown[1]!.trim() || null;
  }
  if (trimmed.length < 3 || trimmed.length > MAX_HEADING_CHARS || /[.!?]$/.test(trimmed)) {
    return null;
  }
  const isNumbered = NUMBERED_PREFIX.test(trimmed);
  const isUppercase = HAS_UPPERCASE.test(trimmed) && trimmed === trimmed.toUpperCase();
  return isNumbered || isUppercase ? trimmed : null;
}

function splitSections(text: string): { section: string; body: string }[] {
  const sections: { section: string; lines: string[] }[] = [{ section: FIRST_SECTION, lines: [] }];
  for (const line of text.split('\n')) {
    const heading = headingOf(line);
    if (heading) {
      sections.push({ section: heading, lines: [] });
    } else {
      sections[sections.length - 1]!.lines.push(line);
    }
  }
  return sections
    .map(({ section, lines }) => ({ section, body: lines.join('\n').trim() }))
    .filter(({ body }) => body.length > 0);
}

export function chunkDocument(
  title: string,
  text: string,
  size: number = CHUNK_CHARS,
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  for (const { section, body } of splitSections(text)) {
    for (const part of splitIntoParts(body, size)) {
      const clean = part.trim();
      if (clean) {
        chunks.push({
          ordinal: chunks.length,
          section,
          text: clean,
          indexed: `${title} > ${section}\n${clean}`,
        });
      }
    }
  }
  return chunks;
}
