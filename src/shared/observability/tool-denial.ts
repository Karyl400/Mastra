export const DENIAL_REASONS: ReadonlySet<string> = new Set([
  'not_authorized',
  'forbidden',
  'requester_denied',
]);
export function isDenial(result: unknown): boolean {
  if (typeof result !== 'object' || result === null) {
    return false;
  }
  const reason = (result as { reason?: unknown }).reason;
  return typeof reason === 'string' && DENIAL_REASONS.has(reason);
}
