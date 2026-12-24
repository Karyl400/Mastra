const LEADERS = ['donne-moi ', 'donne ', 'montre-moi ', 'montre '];
const LINKS = ['sur ', 'de ', 'concernant '];

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function withoutPrefix(text: string, prefixes: readonly string[]): string {
  const found = prefixes.find((prefix) => text.startsWith(prefix));
  return found ? text.slice(found.length) : text;
}

export function parseFeedbackLookup(text: string): string | null {
  let rest = fold(text);
  while (rest.endsWith('?')) {
    rest = rest.slice(0, -1).trimEnd();
  }
  rest = withoutPrefix(withoutPrefix(rest, LEADERS), ['les ', "l'"]);
  if (!rest.startsWith('avis ')) {
    return null;
  }
  const afterLink = withoutPrefix(rest.slice(5), LINKS);
  const name = afterLink === rest.slice(5) ? '' : afterLink.trim();
  return name.length >= 2 && name.length <= 80 ? name : null;
}
