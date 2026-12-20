import { createHash, randomInt } from 'node:crypto';

export function newLoginCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashLoginCode(email: string, code: string): string {
  return createHash('sha256').update(`${email}:${code}`).digest('hex');
}
