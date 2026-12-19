import { createHash, randomBytes } from 'node:crypto';

export const BOOKING_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function hashBookingToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function newBookingToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashBookingToken(token) };
}
