import {
  LOGIN_MAX_ATTEMPTS,
  type ConsumeResult,
  type LoginCodeRepository,
} from '../../../domain/login/login-code.repository';

interface Row {
  codeHash: string;
  expiresAt: Date;
  attempts: number;
}

export class InMemoryLoginCodeRepository implements LoginCodeRepository {
  private readonly rows = new Map<string, Row>();

  async issue(email: string, codeHash: string, expiresAt: Date): Promise<void> {
    this.rows.set(email, { codeHash, expiresAt, attempts: 0 });
  }

  async consume(email: string, codeHash: string, now: Date): Promise<ConsumeResult> {
    const row = this.rows.get(email);
    if (!row) {
      return 'none';
    }
    if (row.expiresAt <= now) {
      this.rows.delete(email);
      return 'expired';
    }
    if (row.codeHash === codeHash) {
      this.rows.delete(email);
      return 'ok';
    }
    row.attempts += 1;
    if (row.attempts >= LOGIN_MAX_ATTEMPTS) {
      this.rows.delete(email);
    }
    return 'wrong';
  }
}
