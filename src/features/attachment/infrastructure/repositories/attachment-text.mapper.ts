import type { AttachmentTextRow } from '../../../../infrastructure/database/schema';
import type { AttachmentTextRecord } from '../../domain/ports/attachment-text.repository';
import type { AttachmentKind } from '../../domain/services/attachment-policy';

export function toAttachmentRecord(row: AttachmentTextRow): AttachmentTextRecord {
  return { ...row, kind: row.kind as AttachmentKind };
}
