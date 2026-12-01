import type {
  AttachmentTextRecord,
  AttachmentTextRepository,
} from '../../domain/ports/attachment-text.repository';

export class InMemoryAttachmentTextRepository implements AttachmentTextRepository {
  private rows: AttachmentTextRecord[] = [];

  async save(record: AttachmentTextRecord): Promise<void> {
    this.rows.push(record);
  }

  async findLatest(conversationKey: string, now: Date): Promise<AttachmentTextRecord | null> {
    const live = this.rows.filter(
      (row) => row.conversationKey === conversationKey && row.expiresAt > now,
    );
    return live.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
  }

  async pruneExpired(now: Date): Promise<number> {
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => row.expiresAt > now);
    return before - this.rows.length;
  }

  async forgetOwner(ownerSlackUserId: string): Promise<number> {
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => row.ownerSlackUserId !== ownerSlackUserId);
    return before - this.rows.length;
  }
}
