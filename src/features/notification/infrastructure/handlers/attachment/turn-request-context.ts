import {
  classifyFiles,
  type SlackFileInfo,
} from '../../../../attachment/domain/services/file-intake';
import { writeAttachedFile } from '../../../../../shared/interview/attached-file-note';
import {
  buildSlackRequestContext,
  type SlackToolContext,
} from '../../../../../shared/slack-request-context';

export type TurnContext = Omit<SlackToolContext, 'eventTs'> & {
  readonly event: { readonly ts?: string; readonly files?: readonly SlackFileInfo[] };
};

export function buildTurnRequestContext({ event, ...context }: TurnContext) {
  const requestContext = buildSlackRequestContext({ ...context, eventTs: event.ts });
  const intake = classifyFiles(event.files);
  if (intake.verdict === 'accepted' && intake.file.id && intake.file.name) {
    writeAttachedFile(requestContext, { id: intake.file.id, name: intake.file.name });
  }
  return requestContext;
}
