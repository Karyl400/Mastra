import { checkInterviewLocation } from '../../../../vendor/src/features/recruitment/domain/services/interview-email';

const CONTROL = /[\u0000-\u001f\u007f]/;

export function checkLocationStrict(location: string | undefined): { ok: boolean } {
  if (!location) return { ok: true };
  return { ok: !CONTROL.test(location) && checkInterviewLocation(location).ok };
}
