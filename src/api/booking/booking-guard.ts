import { createHash } from 'node:crypto';
import { z } from 'zod';

import { DrizzleRateLimitRepository } from '../../features/notification/infrastructure/repositories/drizzle-rate-limit.repository';
import { BOOKING_TOKEN_PATTERN } from '../../shared/booking/booking-token';
import { logger } from '../../shared/logger';

const WINDOW_MS = 60_000;

export const READ_LIMIT_PER_MINUTE = 30;

export const BOOK_LIMIT_PER_MINUTE = 8;

export const bookingBody = z.object({
  slotId: z.string().min(3).max(80),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
});

export function isWellFormedToken(token: string | undefined): token is string {
  return typeof token === 'string' && BOOKING_TOKEN_PATTERN.test(token);
}

export function clientKey(forwardedFor: string | undefined): string {
  const last = forwardedFor?.split(',').pop()?.trim() || 'unknown';
  return createHash('sha256').update(last).digest('hex').slice(0, 16);
}

const limiter = new DrizzleRateLimitRepository();

function countInWindow(prefix: string, now: Date): Promise<number> {
  const bucket = Math.floor(now.getTime() / WINDOW_MS);
  const windowStart = new Date(bucket * WINDOW_MS);
  return limiter.increment(
    `${prefix}:${bucket}`,
    windowStart,
    new Date(windowStart.getTime() + 2 * WINDOW_MS),
  );
}

export async function withinLimit(
  scope: 'read' | 'book',
  client: string,
  limit: number,
  now = new Date(),
): Promise<boolean> {
  try {
    return (await countInWindow(`booking:${scope}:${client}`, now)) <= limit;
  } catch (error) {
    logger.error('Limite de débit de la réservation illisible, requête refusée', {
      error: String(error),
    });
    return false;
  }
}
