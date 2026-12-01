function isKept(code: number): boolean {
  return code === 9 || code === 10 || (code >= 32 && code !== 127);
}

function stripControlCharacters(raw: string): string {
  let kept = '';
  for (const character of raw) {
    if (isKept(character.codePointAt(0) ?? 0)) {
      kept += character;
    }
  }
  return kept;
}

function collapseBlankLines(lines: readonly string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    if (line !== '' || out[out.length - 1] !== '') {
      out.push(line);
    }
  }
  return out;
}

export function normalizeExtractedText(raw: string): string {
  const unified = stripControlCharacters(raw.replace(/\r\n?/g, '\n'));
  return collapseBlankLines(unified.split('\n').map((line) => line.trimEnd()))
    .join('\n')
    .trim();
}
