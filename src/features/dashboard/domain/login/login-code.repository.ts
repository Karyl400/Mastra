export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000;

export const LOGIN_MAX_ATTEMPTS = 5;

export type ConsumeResult = 'ok' | 'wrong' | 'expired' | 'none';

export interface LoginCodeRepository {
  issue(email: string, codeHash: string, expiresAt: Date): Promise<void>;

  consume(email: string, codeHash: string, now: Date): Promise<ConsumeResult>;
}
