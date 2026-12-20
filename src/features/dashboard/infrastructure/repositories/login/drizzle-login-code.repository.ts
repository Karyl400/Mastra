import { and, eq, sql } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../../infrastructure/database/connection';
import { dashboardLoginCodes } from '../../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../../shared/rows-affected';
import {
  LOGIN_MAX_ATTEMPTS,
  type ConsumeResult,
  type LoginCodeRepository,
} from '../../../domain/login/login-code.repository';

const byEmail = (email: string) => eq(dashboardLoginCodes.email, email);

export class DrizzleLoginCodeRepository implements LoginCodeRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async issue(email: string, codeHash: string, expiresAt: Date): Promise<void> {
    await this.resolveDb()
      .insert(dashboardLoginCodes)
      .values({ email, codeHash, expiresAt, attempts: 0 })
      .onConflictDoUpdate({
        target: dashboardLoginCodes.email,
        set: { codeHash, expiresAt, attempts: 0 },
      });
  }

  async consume(email: string, codeHash: string, now: Date): Promise<ConsumeResult> {
    const db = this.resolveDb();
    const row = await db.select().from(dashboardLoginCodes).where(byEmail(email)).get();
    if (!row) {
      return 'none';
    }
    if (row.expiresAt <= now) {
      await db.delete(dashboardLoginCodes).where(byEmail(email));
      return 'expired';
    }
    const taken = await db
      .delete(dashboardLoginCodes)
      .where(and(byEmail(email), eq(dashboardLoginCodes.codeHash, codeHash)));
    if (affectedRowsOrThrow(taken, 'la prise du code de connexion') === 1) {
      return 'ok';
    }
    await this.recordMiss(db, email, row.attempts + 1);
    return 'wrong';
  }

  private async recordMiss(db: DatabaseInstance, email: string, attempts: number): Promise<void> {
    if (attempts >= LOGIN_MAX_ATTEMPTS) {
      await db.delete(dashboardLoginCodes).where(byEmail(email));
      return;
    }
    await db
      .update(dashboardLoginCodes)
      .set({ attempts: sql`${dashboardLoginCodes.attempts} + 1` })
      .where(byEmail(email));
  }
}
