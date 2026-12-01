import { makeReadAttachment } from '../features/attachment/application/tools/read-attachment';
import { DrizzleAttachmentTextRepository } from '../features/attachment/infrastructure/repositories/drizzle-attachment-text.repository';

export function buildAttachmentTools() {
  return {
    readAttachment: makeReadAttachment({ repository: new DrizzleAttachmentTextRepository() }),
  };
}
