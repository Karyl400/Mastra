import { eq, lt } from 'drizzle-orm';
import { affectedRowsOrFallback, affectedRowsOrThrow } from '../../../../shared/rows-affected';
import { logger } from '../../../../shared/logger';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { pendingInterviewEmail } from '../../../../infrastructure/database/schema';
import { toPendingEmail as toDomain, toPendingValues } from './pending-email-row';
import type {
  PendingInterviewEmail,
  PendingInterviewEmailRepository,
} from '../../domain/ports/pending-email.repository';

export class DrizzlePendingInterviewEmailRepository implements PendingInterviewEmailRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async save(pending: PendingInterviewEmail): Promise<void> {
    const db = this.resolveDb();
    const values = toPendingValues(pending);

    await db
      .insert(pendingInterviewEmail)
      .values(values)
      .onConflictDoUpdate({ target: pendingInterviewEmail.conversationId, set: values });
  }

  async find(conversationId: string): Promise<PendingInterviewEmail | null> {
    const db = this.resolveDb();
    const row = await db
      .select()
      .from(pendingInterviewEmail)
      .where(eq(pendingInterviewEmail.conversationId, conversationId))
      .get();

    return row ? toDomain(row) : null;
  }

  async clear(conversationId: string): Promise<number> {
    const db = this.resolveDb();
    const result = await db
      .delete(pendingInterviewEmail)
      .where(eq(pendingInterviewEmail.conversationId, conversationId));

    return affectedRowsOrFallback(result, 'la prise d’un email d’entretien', 0, (message) =>
      logger.error(message),
    );
  }

  async pruneOlderThan(cutoff: Date): Promise<number> {
    const db = this.resolveDb();
    const result = await db
      .delete(pendingInterviewEmail)
      .where(lt(pendingInterviewEmail.createdAt, cutoff));

    return affectedRowsOrThrow(result, 'la purge des préparations de candidature');
  }
}
