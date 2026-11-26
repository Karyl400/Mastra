import { sanitizeDocumentText } from '../../../../vendor/src/shared/security/agent-output';
import { channelByName } from '../../../../shared/channels';
import { isManagerPerson, requesterFor } from '../../../../shared/people';
import { actOnEmail, DENIED } from '../../../../shared/write/rules';
import { displayName, lookupByEmail } from '../../../../shared/people-lookup';
import { claimRun, releaseRun, runKey } from '../../../../shared/run-guard';
import { captureEffect, setStatus } from '../../../../shared/write/effects';
import type { DocumentInput, InviteInput, StatusInput } from './inputs';

type Run = { sessionId: string; callId: string };
const ALREADY = 'Ce document est déjà parti dans ce tour. Ne le régénère pas.';

export function applyStatus(input: StatusInput, principalId: string | undefined) {
  const check = actOnEmail(principalId, input.email);
  if (!check.ok) return { status: 'refused' as const };
  const target = check.target;
  setStatus(target.id, input.status);
  return { status: 'updated' as const, newStatus: input.status };
}

export function slug(title: string): string {
  return (
    title
      .normalize('NFD')
      .replace(/\p{M}+/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'document'
  );
}

export async function produceDocument(
  input: DocumentInput,
  run: Run,
  principalId: string | undefined,
) {
  const check = actOnEmail(principalId, input.email);
  if (!check.ok) return { status: 'refused' as const, hint: DENIED.forbidden };
  const target = check.target;
  const key = runKey(run.sessionId, run.callId);
  if (!claimRun(key)) return { status: 'refused' as const, hint: ALREADY };
  const title = sanitizeDocumentText(input.title).text;
  const content = sanitizeDocumentText(input.content).text;
  try {
    await captureEffect('document', { to: target.email, type: input.type, title, content });
  } catch (error) {
    releaseRun(key);
    throw error;
  }
  return {
    status: 'delivered' as const,
    recipient: displayName(target),
    filename: `${slug(title)}.pdf`,
  };
}

export async function inviteTo(input: InviteInput, principalId: string | undefined) {
  if (!isManagerPerson(requesterFor(principalId))) return { status: 'refused' as const };
  const channel = channelByName(input.channel);
  const target = lookupByEmail(input.email);
  if (!channel || !target) return { status: 'refused' as const };
  await captureEffect('invite', { channel: channel.name, to: target.email });
  return { status: 'invited' as const, channel: channel.name, recipient: displayName(target) };
}
