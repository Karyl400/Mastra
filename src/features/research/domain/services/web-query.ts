const MAX_QUERY_CHARS = 120;
const MIN_QUERY_CHARS = 3;

const PRIVATE_PATTERNS: readonly RegExp[] = [
  /<@[A-Z0-9]{3,20}>/g,
  /<#[^>]{1,100}>/g,
  /https?:\/\/\S{1,300}/gi,
  /\S{1,64}@\S{1,128}/g,
  /\+?\d[\d\s().-]{6,18}\d/g,
  /\b[UWCDG][A-Z0-9]{8,12}\b/g,
];

export interface WebQuery {
  readonly text: string;
  readonly redactions: number;
}

export function prepareWebQuery(raw: string): WebQuery | null {
  let redactions = 0;
  let text = raw;
  for (const pattern of PRIVATE_PATTERNS) {
    text = text.replace(pattern, () => {
      redactions += 1;
      return ' ';
    });
  }
  text = text.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_CHARS).trim();
  if (text.length < MIN_QUERY_CHARS || !/\p{L}{2}/u.test(text)) {
    return null;
  }
  return { text, redactions };
}
