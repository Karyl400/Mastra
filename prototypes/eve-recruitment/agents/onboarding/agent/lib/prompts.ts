import { sanitizeDocumentText } from '../../../../vendor/src/shared/security/agent-output';
import type { DocumentInput, InviteInput, StatusInput } from './inputs';

const clean = (text: string): string => sanitizeDocumentText(text).text;

export function statusPrompt({ input }: { input: StatusInput }): string {
  return `Marquer le parcours de ${input.email ?? 'toi'} comme « ${input.status} » ?`;
}

export function documentPrompt({ input }: { input: DocumentInput }): string {
  return `Produire « ${clean(input.title)} » (${input.type}) pour ${input.email ?? 'toi'} ?\n\n${clean(input.content)}`;
}

export function invitePrompt({ input }: { input: InviteInput }): string {
  return `Inviter ${input.email} dans #${input.channel} ?`;
}
