import { opinionBody } from '../../../../shared/interview/interview-opinion-reply';
import {
  NOTIFICATION_BODY_PLACEHOLDER,
  sanitizeNotificationBody,
} from '../../../../shared/security/agent-output';

export const MAX_OPINION_LENGTH = 1000;

export type FeedbackReading =
  | { kind: 'opinion'; text: string }
  | { kind: 'declined' }
  | { kind: 'absent' }
  | { kind: 'unrelated' };

const DECLINE = /^(pas d avis|passe|je n ai pas d avis|aucun avis)$/;

const ABSENT_SUBJECT = /^(?:(?:il|elle|le candidat|la candidate) )/;
const ABSENT_A = /^(?:est )?(?:absente?|pas venue?|no show)$/;
const ABSENT_B = /^(?:n est pas venue?|ne s est pas (?:presentee?|montree?))$/;

function readsAsAbsent(folded: string): boolean {
  const core = folded.replace(ABSENT_SUBJECT, '').replace(/ a l entretien$/, '');
  return ABSENT_A.test(core) || ABSENT_B.test(core);
}

function foldForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/['’`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function withoutTrailingMarks(text: string): string {
  let end = text.length;
  while (end > 0 && (text[end - 1] === '.' || text[end - 1] === '!')) {
    end -= 1;
  }
  return text.slice(0, end).trim();
}

export function readFeedbackReply(text: string): FeedbackReading {
  const trimmed = text.trim();
  if (DECLINE.test(withoutTrailingMarks(foldForMatch(trimmed)))) {
    return { kind: 'declined' };
  }
  if (readsAsAbsent(withoutTrailingMarks(foldForMatch(trimmed)))) {
    return { kind: 'absent' };
  }
  const body = opinionBody(trimmed) ?? '';
  if (!/[\p{L}\p{N}]/u.test(body)) {
    return { kind: 'unrelated' };
  }
  const clean = sanitizeNotificationBody(body.slice(0, MAX_OPINION_LENGTH * 2)).text;
  if (clean === NOTIFICATION_BODY_PLACEHOLDER) {
    return { kind: 'unrelated' };
  }
  return { kind: 'opinion', text: clean.slice(0, MAX_OPINION_LENGTH) };
}
