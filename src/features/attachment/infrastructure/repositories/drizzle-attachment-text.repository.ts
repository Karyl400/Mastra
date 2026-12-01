import { and, desc, eq, gt, lte } from 'drizzle-orm';

import { getDb, type DatabaseInstance } from '../../../../infrastructure/database/connection';
import { attachmentTexts } from '../../../../infrastructure/database/schema';
import { affectedRowsOrThrow } from '../../../../shared/rows-affected';
import type {
  AttachmentTextRecord,
  AttachmentTextRepository,
} from '../../domain/ports/attachment-text.repository';
import { toAttachmentRecord } from './attachment-text.mapper';

export class DrizzleAttachmentTextRepository implements AttachmentTextRepository {
  constructor(private readonly resolveDb: () => DatabaseInstance = getDb) {}

  async save(record: AttachmentTextRecord): Promise<void> {
    await this.resolveDb().insert(attachmentTexts).values(record);
  }

  async findLatest(conversationKey: string, now: Date): Promise<AttachmentTextRecord | null> {
    const row = await this.resolveDb()
      .select()
      .from(attachmentTexts)
      .where(
        and(
          eq(attachmentTexts.conversationKey, conversationKey),
          gt(attachmentTexts.expiresAt, now),
        ),
      )
      .orderBy(desc(attachmentTexts.createdAt))
      .get();
    return row ? toAttachmentRecord(row) : null;
  }

  async pruneExpired(now: Date): Promise<number> {
    const result = await this.resolveDb()
      .delete(attachmentTexts)
      .where(lte(attachmentTexts.expiresAt, now));
    return affectedRowsOrThrow(result, 'la purge du texte des documents');
  }

  async forgetOwner(ownerSlackUserId: string): Promise<number> {
    const result = await this.resolveDb()
      .delete(attachmentTexts)
      .where(eq(attachmentTexts.ownerSlackUserId, ownerSlackUserId));
    return affectedRowsOrThrow(result, 'l’effacement du texte des documents');
  }
}
