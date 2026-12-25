export function missionsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.MISSIONS === 'on';
}

const MISSION_PHRASES = [
  'en\\s+arri[eè]re[-\\s]plan',
  'en\\s+t[aâ]che\\s+de\\s+fond',
  'pr[eé]viens[-\\s]moi\\s+(?:quand|lorsque|une\\s+fois)',
  '(?:lance|d[eé]marre|cr[eé]e)\\s+une\\s+mission',
  '(?:ma|mes)\\s+missions?',
  '(?:fais|lance|programme)(?:[-\\s]moi)?\\s+une\\s+veille',
];

// eslint-disable-next-line security/detect-non-literal-regexp
export const MISSION_PATTERN = new RegExp(
  `(?<!\\p{L})(?:${MISSION_PHRASES.join('|')})(?!\\p{L})`,
  'u',
);
