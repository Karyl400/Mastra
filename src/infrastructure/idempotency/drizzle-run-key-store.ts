import { createHash } from 'node:crypto';

import { and, eq, gt, lte } from 'drizzle-orm';

import { getDb } from '../database/connection';
import type { DatabaseInstance } from '../database/connection-types';
import { toolRunKeys } from '../database/schema';
import type { RunKeyStore } from '../../shared/idempotency/run-key-store';

function storedKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export class DrizzleRunKeyStore implements RunKeyStore {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async find(key: string, at: number): Promise<string | undefined> {
    const [row] = await this.resolveDb()
      .select({ value: toolRunKeys.value })
      .from(toolRunKeys)
      .where(and(eq(toolRunKeys.key, storedKey(key)), gt(toolRunKeys.expiresAt, at)))
      .limit(1);
    return row?.value;
  }

  async save(key: string, value: string, at: number, expiresAt: number): Promise<void> {
    const db = this.resolveDb();
    await db.delete(toolRunKeys).where(lte(toolRunKeys.expiresAt, at));
    await db
      .insert(toolRunKeys)
      .values({ key: storedKey(key), value, expiresAt })
      .onConflictDoUpdate({ target: toolRunKeys.key, set: { value, expiresAt } });
  }
}
