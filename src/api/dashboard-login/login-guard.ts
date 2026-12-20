import { createHash } from 'node:crypto';
import { z } from 'zod';

import { DrizzleRateLimitRepository } from '../../features/notification/infrastructure/repositories/drizzle-rate-limit.repository';
import { logger } from '../../shared/logger';

const WINDOW_MS = 60 * 60 * 1000;

export const REQUEST_PER_EMAIL = 3;

export const REQUEST_PER_CLIENT = 10;

export const VERIFY_PER_CLIENT = 20;

export const requestBody = z.object({ email: z.string().trim().toLowerCase().email().max(120) });

export const verifyBody = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});

const limiter = new DrizzleRateLimitRepository();

export function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function hourWindow(now: Date): { bucket: number; start: Date } {
  const bucket = Math.floor(now.getTime() / WINDOW_MS);
  return { bucket, start: new Date(bucket * WINDOW_MS) };
}

function countFor(scope: string, key: string, now: Date): Promise<number> {
  const { bucket, start } = hourWindow(now);
  const expiresAt = new Date(start.getTime() + 2 * WINDOW_MS);
  return limiter.increment(`dashboard-login:${scope}:${digest(key)}:${bucket}`, start, expiresAt);
}

export async function withinHourlyLimit(
  scope: string,
  key: string,
  limit: number,
  now = new Date(),
): Promise<boolean> {
  try {
    return (await countFor(scope, key, now)) <= limit;
  } catch (error) {
    logger.error('Limite de débit de la connexion illisible, requête refusée', {
      error: String(error),
    });
    return false;
  }
}
