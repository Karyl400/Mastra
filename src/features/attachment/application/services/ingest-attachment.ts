import { createHash, randomUUID } from 'node:crypto';
import type { IngestDeps, IngestInput, IngestOutcome } from './ingest-types';
import type { AttachmentKind } from '../../domain/services/attachment-policy';
import { capForStorage } from '../../domain/services/text-parts';
import { detectAttachmentKind } from '../../domain/services/content-signature';
import { expiryOf } from '../../domain/services/attachment-policy';
import { storedFilename } from '../../domain/services/stored-filename';
import { indexPassages } from './index-passages';

type Extraction =
  | {
      readonly ok: true;
      readonly bytes: Uint8Array;
      readonly kind: AttachmentKind;
      readonly text: string;
    }
  | { readonly ok: false; readonly reason: Extract<IngestOutcome, { ok: false }>['reason'] };

async function fetchAndExtract(input: IngestInput, deps: IngestDeps): Promise<Extraction> {
  const downloaded = await deps.download(input.file.url_private ?? '');
  if (!downloaded.ok) {
    return downloaded;
  }
  const kind = detectAttachmentKind(downloaded.bytes, input.file.name ?? '');
  if (!kind) {
    return { ok: false, reason: 'wrong_type' };
  }
  const extracted = await deps.extractor.extract(downloaded.bytes, kind);
  return extracted.ok
    ? { ok: true, bytes: downloaded.bytes, kind, text: extracted.text }
    : extracted;
}

type Read = Extract<Extraction, { ok: true }>;

function recordOf(input: IngestInput, read: Read, now: Date) {
  const capped = capForStorage(read.text);
  return {
    id: randomUUID(),
    ownerSlackUserId: input.ownerSlackUserId,
    conversationKey: input.conversationKey,
    filename: storedFilename(input.file.name ?? '', read.kind),
    kind: read.kind,
    sha256: createHash('sha256').update(read.bytes).digest('hex'),
    text: capped.text,
    truncated: capped.truncated,
    createdAt: now,
    expiresAt: expiryOf(now),
  };
}

export async function ingestAttachment(
  input: IngestInput,
  deps: IngestDeps,
): Promise<IngestOutcome> {
  const read = await fetchAndExtract(input, deps);
  if (!read.ok) {
    return read;
  }
  const record = recordOf(input, read, (deps.now ?? (() => new Date()))());
  try {
    await deps.repository.save(record);
  } catch {
    return { ok: false, reason: 'storage_failed' };
  }
  if (deps.index) {
    await indexPassages(deps.index, record).catch(() => 0);
  }
  return { ok: true, kind: read.kind, truncated: record.truncated };
}
