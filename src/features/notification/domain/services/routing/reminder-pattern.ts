const LB = '(?<![\\p{L}])';
const RB = '(?![\\p{L}])';

const REMINDER_ADDRESSEE = new RegExp(`${LB}rappelle[\\s-](?:moi|lui|nous|leur|les)${RB}`, 'iu');

const WHEN_WORDS = [
  'demain',
  'apres-demain',
  'après-demain',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
  'ce soir',
  'cet apres-midi',
  'cet après-midi',
  'la semaine prochaine',
  'le mois prochain',
] as const;

// eslint-disable-next-line security/detect-non-literal-regexp
const WHEN_MARKER = new RegExp(
  `${LB}(?:${WHEN_WORDS.join('|')}|dans \\d+|le \\d{1,2}|\\d{1,2}h|\\d{4}-\\d{2}-\\d{2})`,
  'iu',
);

export function asksForAScheduledReminder(lowerText: string): boolean {
  return REMINDER_ADDRESSEE.test(lowerText) && WHEN_MARKER.test(lowerText);
}
