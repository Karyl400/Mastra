import { createHash } from 'node:crypto';

export function feedbackIdOf(to: string, startsAt: Date): string {
  return createHash('sha256')
    .update(`${to.trim().toLowerCase()}|${startsAt.getTime()}`)
    .digest('hex')
    .slice(0, 32);
}
