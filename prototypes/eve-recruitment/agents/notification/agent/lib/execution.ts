import { sanitizeDocumentText } from '../../../../vendor/src/shared/security/agent-output';
import { displayName, lookupByEmail } from '../../../../shared/people-lookup';
import { claimRun, releaseRun, runKey } from '../../../../shared/run-guard';
import { captureEffect, rememberSent, sentTo } from '../../../../shared/write/effects';
import { requesterFor } from '../../../../shared/people';
import { actOnEmail, DENIED, mayAct } from '../../../../shared/write/rules';
import type { ReminderInput, SendInput } from './inputs';

type Run = { sessionId: string; callId: string; principalId?: string };
const ALREADY = 'Cet envoi est déjà parti dans ce tour. Ne le renvoie pas.';

export async function sendNotice(input: SendInput, run: Run, now = new Date()) {
  const check = actOnEmail(run.principalId, input.recipientEmail);
  if (!check.ok) return { status: 'refused' as const, hint: DENIED.forbidden };
  const target = check.target;
  const key = runKey(run.sessionId, run.callId);
  if (!claimRun(key)) return { status: 'refused' as const, hint: ALREADY };
  const subject = sanitizeDocumentText(input.subject).text;
  const body = sanitizeDocumentText(input.body).text;
  try {
    await captureEffect('email', { to: target.email, subject, body });
  } catch (error) {
    releaseRun(key);
    throw error;
  }
  rememberSent(target.id, { subject, sentOn: now.toISOString().slice(0, 10) });
  return { status: 'sent' as const, recipient: displayName(target) };
}

export async function scheduleNotice(input: ReminderInput, principalId: string | undefined) {
  const requester = requesterFor(principalId);
  const target = input.recipientEmail ? lookupByEmail(input.recipientEmail) : requester;
  if (!requester || !target || !mayAct(requester, target)) return { status: 'refused' as const };
  const message = sanitizeDocumentText(input.message).text;
  await captureEffect('reminder', { to: target.email, message, dueOn: input.dueOn });
  return { status: 'scheduled' as const, deliveredOn: `le ${input.dueOn} au matin` };
}

export function historyFor(personId: string) {
  return sentTo(personId);
}
