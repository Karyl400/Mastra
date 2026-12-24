const PREAMBLES: readonly string[] = [
  "voici ce que j'ai trouvé",
  "voici ce que j'ai pu trouver",
  "voilà ce que j'ai trouvé",
  'voici les résultats',
];

const WEB_NOTE_STARTS: readonly string[] = [
  "l'information",
  "l'info",
  'ces information',
  'cette information',
];

const SOURCES_HEADER = /\n[ \t]*sources?[ \t]*:/i;
const MARKER = /\[\d{1,2}\]/g;
const SPACES = / {2,}/g;
const SPACE_BEFORE_PUNCT = / ([.,;:!?])/g;

function fold(text: string): string {
  return text.replaceAll('’', "'").toLocaleLowerCase('fr');
}

function stripPreamble(text: string): string {
  const folded = fold(text.trimStart());
  const lead = text.length - text.trimStart().length;
  for (const preamble of PREAMBLES) {
    if (folded.startsWith(preamble)) {
      return text.slice(lead + preamble.length).replace(/^[ :,.]+/, '');
    }
  }
  return text;
}

function isNoise(sentence: string): boolean {
  const folded = fold(sentence).replace(/[.!?]$/, '');
  const mentionsWeb = folded.includes('web') || folded.includes('internet');
  return (
    folded.startsWith('source') ||
    folded === 'à vérifier' ||
    folded === 'donc à vérifier' ||
    folded.startsWith('pense à vérifier') ||
    folded.startsWith('pensez à vérifier') ||
    (mentionsWeb && WEB_NOTE_STARTS.some((start) => folded.startsWith(start)))
  );
}

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s/u);
}

export function tidyWebAnswer(raw: string): string {
  const cut = raw.search(SOURCES_HEADER);
  const body = (cut === -1 ? raw : raw.slice(0, cut))
    .replaceAll('[lien retiré]', '')
    .replace(MARKER, '');
  const kept = splitSentences(stripPreamble(body))
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !isNoise(part));
  const joined = kept.join(' ').replace(SPACES, ' ').replace(SPACE_BEFORE_PUNCT, '$1').trim();
  const cleaned = joined.charAt(0).toLocaleUpperCase('fr') + joined.slice(1);
  return cleaned.length > 0 ? cleaned : raw;
}
