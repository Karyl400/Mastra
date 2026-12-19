export function opinionBody(text: string): string | null {
  const trimmed = text.trim();
  if (!/^avis/iu.test(trimmed)) {
    return null;
  }
  const rest = trimmed.slice(4).trimStart();
  return /^[:\-–]/u.test(rest) ? rest.slice(1).trim() : null;
}

export function isOpinionReply(text: string): boolean {
  return opinionBody(text) !== null;
}
