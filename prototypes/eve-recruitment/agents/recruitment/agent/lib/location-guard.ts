import { checkInterviewLocation } from '../../../../vendor/src/features/recruitment/domain/services/interview-email';

const CONTROL = /[\u0000-\u001f\u007f]/;
const LINK_LIKE = /(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)+\/\S*/gi;

function asUrl(candidate: string): string {
  return /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
}

export function checkLocationStrict(location: string | undefined): { ok: boolean } {
  if (!location) return { ok: true };
  if (CONTROL.test(location)) return { ok: false };
  const links = location.match(LINK_LIKE) ?? [];
  return { ok: links.every((link) => checkInterviewLocation(asUrl(link)).ok) };
}
