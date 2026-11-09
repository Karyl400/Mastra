import { errorMessage } from '../errors';
import type { FailedLinkKind } from './turn-recorder';

const QUOTA = /quota|rate.?limit|resource_exhausted|tokens per (?:day|minute)/i;
const TIMEOUT = /time(?:d)? ?out/i;

function statusOf(error: unknown): number | null {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && typeof current === 'object' && current !== null; depth += 1) {
    const code = (current as { statusCode?: unknown }).statusCode;
    if (typeof code === 'number') {
      return code;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

export function classifyLinkFailure(error: unknown): {
  status: number | null;
  kind: FailedLinkKind;
} {
  const status = statusOf(error);
  const message = typeof error === 'object' && error !== null ? errorMessage(error) : '';
  const name = error instanceof Error ? error.name : '';
  if (status === 429 || QUOTA.test(message)) {
    return { status, kind: 'quota' };
  }
  if (status === 400 || status === 422) {
    return { status, kind: 'schema' };
  }
  if (name === 'AbortError' || name === 'TimeoutError' || TIMEOUT.test(message)) {
    return { status, kind: 'timeout' };
  }
  return { status, kind: 'other' };
}
