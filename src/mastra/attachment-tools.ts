import { eraseTools } from '../shared/agent-runtime';
import { makeReadAttachment } from '../features/attachment/application/tools/read-attachment';
import { ingestAttachment } from '../features/attachment/application/services/ingest-attachment';
import type { AttachmentTurnPort } from '../features/attachment/application/services/attachment-turn';
import { DrizzleAttachmentTextRepository } from '../features/attachment/infrastructure/repositories/drizzle-attachment-text.repository';
import { AttachmentTextExtractorService } from '../features/attachment/infrastructure/services/attachment-text-extractor.service';
import type { KnowledgeErasurePort } from '../features/knowledge/application/services/knowledge-erasure.service';
import type { AttachmentTextRepository } from '../features/attachment/domain/ports/attachment-text.repository';
import type { ChunkIndexRepository } from '../features/attachment/domain/ports/chunk-index.repository';
import { passageIndexDeps, passageSearchDeps, passageStoreForErasure } from './passage-wiring';
import { downloadSlackFile } from '../features/attachment/infrastructure/services/slack-file-downloader';

export function buildAttachmentTools() {
  return eraseTools({
    readAttachment: makeReadAttachment({
      repository: new DrizzleAttachmentTextRepository(),
      search: passageSearchDeps(),
    }),
  });
}

export function buildAttachmentTurn(botToken: string): AttachmentTurnPort {
  const deps = {
    download: (url: string) => downloadSlackFile(url, botToken),
    extractor: new AttachmentTextExtractorService(),
    repository: new DrizzleAttachmentTextRepository(),
    index: passageIndexDeps(),
  };
  return (input) => ingestAttachment(input, deps);
}

export function withAttachmentErasure(
  inner: KnowledgeErasurePort,
  repository: AttachmentTextRepository = new DrizzleAttachmentTextRepository(),
  chunks: ChunkIndexRepository | null = passageStoreForErasure(),
): KnowledgeErasurePort {
  return {
    async forget(scope) {
      const report = await inner.forget(scope);
      try {
        const attachments =
          (await repository.forgetOwner(scope.slackUserId)) +
          (chunks ? await chunks.forgetOwner(scope.slackUserId) : 0);
        return { ...report, messages: report.messages + attachments };
      } catch {
        return { ...report, partial: true };
      }
    },
  };
}
