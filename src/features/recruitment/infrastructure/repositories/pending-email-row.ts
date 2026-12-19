import type { PendingInterviewEmailRow } from '../../../../infrastructure/database/schema';
import {
  pendingKindOf,
  type PendingInterviewEmail,
} from '../../domain/ports/pending-email.repository';

export function toPendingEmail(row: PendingInterviewEmailRow): PendingInterviewEmail {
  return {
    conversationId: row.conversationId,
    requesterUserId: row.requesterUserId,
    to: row.to,
    candidateName: row.candidateName,
    startsAt: row.startsAt,
    position: row.position,
    location: row.location,
    replyTo: row.replyTo,
    kind: pendingKindOf(row.kind),
    reminder: row.reminder ?? false,
    attachmentFileId: row.attachmentFileId,
    attachmentName: row.attachmentName,
    createdAt: row.createdAt,
  };
}

export function toPendingValues(pending: PendingInterviewEmail) {
  return {
    conversationId: pending.conversationId,
    requesterUserId: pending.requesterUserId,
    to: pending.to,
    candidateName: pending.candidateName ?? null,
    startsAt: pending.startsAt,
    position: pending.position ?? null,
    location: pending.location ?? null,
    replyTo: pending.replyTo ?? null,
    kind: pending.kind ?? null,
    reminder: pending.reminder ?? false,
    attachmentFileId: pending.attachmentFileId ?? null,
    attachmentName: pending.attachmentName ?? null,
    createdAt: pending.createdAt,
  };
}
