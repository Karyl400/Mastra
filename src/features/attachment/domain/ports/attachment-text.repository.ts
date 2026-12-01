import type { AttachmentKind } from '../services/attachment-policy';

export interface AttachmentTextRecord {
  readonly id: string;
  readonly ownerSlackUserId: string;
  readonly conversationKey: string;
  readonly filename: string;
  readonly kind: AttachmentKind;
  readonly sha256: string;
  readonly text: string;
  readonly truncated: boolean;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export interface AttachmentTextRepository {
  save(record: AttachmentTextRecord): Promise<void>;
  findLatest(conversationKey: string, now: Date): Promise<AttachmentTextRecord | null>;
  pruneExpired(now: Date): Promise<number>;
  forgetOwner(ownerSlackUserId: string): Promise<number>;
}
