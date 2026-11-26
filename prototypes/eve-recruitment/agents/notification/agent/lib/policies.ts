import type { ApprovalContext, ApprovalStatus } from 'eve/tools/approval';

import { actOnEmail, approvalFor, denied, principalOf } from '../../../../shared/write/rules';
import type { ReminderInput, SendInput } from './inputs';

const PAST =
  'Cette date est déjà passée ou vaut aujourd’hui. Redemande-la, vérifie le jour ET l’année.';
const FAR = 'Cette date est à plus d’un an. Vérifie l’année, puis redemande.';
const DAY_MS = 86_400_000;

export function checkDueOn(dueOn: string, now: Date): string | null {
  const due = Date.parse(`${dueOn}T00:00:00Z`);
  if (Number.isNaN(due)) return 'La date n’est pas lisible. Redemande-la.';
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  if (due <= today) return PAST;
  return due - today > 366 * DAY_MS ? FAR : null;
}

export function decideSend(ctx: ApprovalContext<SendInput>): ApprovalStatus {
  const input = ctx.toolInput as Partial<SendInput> | undefined;
  if (!input?.recipientEmail) return denied('Il manque l’adresse du destinataire.');
  const check = actOnEmail(principalOf(ctx), input.recipientEmail);
  return check.ok ? 'user-approval' : check.status;
}

export function decideReminder(ctx: ApprovalContext<ReminderInput>): ApprovalStatus {
  const input = ctx.toolInput as Partial<ReminderInput> | undefined;
  const check = actOnEmail(principalOf(ctx), input?.recipientEmail);
  if (!check.ok) return check.status;
  const problem = checkDueOn(input?.dueOn ?? '', new Date());
  return problem ? denied(problem) : approvalFor(check.requester, check.target);
}
