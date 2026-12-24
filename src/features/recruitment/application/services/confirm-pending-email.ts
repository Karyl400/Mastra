import { logger } from '../../../../shared/logger';
import { attachInterviewDocument } from './attachment/attach-interview-document';
export {
  SEND_FAILED_REPLY,
  expiredReply,
  type ConfirmOutcome,
  type ConfirmPendingEmailDeps,
} from './pending-email/confirm-contract';
import type { ConfirmOutcome, ConfirmPendingEmailDeps } from './pending-email/confirm-contract';
import * as invite from './pending-email/render-pending-email';
import { parseInterviewSchedule } from '../../domain/value-objects/interview-schedule';
import {
  PENDING_EMAIL_TTL_MS,
  type PendingInterviewEmail,
} from '../../domain/ports/pending-email.repository';

export const NOT_YOURS_REPLY =
  'Cet email a été préparé par quelqu’un d’autre — c’est à cette personne de le confirmer.';

export const CANCELLED_REPLY =
  'D’accord, je ne l’envoie pas. Rien n’est parti. Redemande-le-moi quand tu veux.';

export const ALREADY_SETTLED_REPLY =
  'Cet email a déjà été tranché — il n’y a plus rien en attente de mon côté.';

export function sentReply(pending: PendingInterviewEmail, humanReadableDate: string): string {
  const nom = pending.candidateName?.trim();
  const qui = nom ? `${nom} (${pending.to})` : pending.to;
  return `C’est envoyé à *${qui}*, pour le *${humanReadableDate}*.`;
}

export function pendingReminder(pending: PendingInterviewEmail): string {
  const nom = pending.candidateName?.trim() || pending.to;
  return `_(Au fait : l’email d’entretien pour ${nom} attend toujours ton « oui » — ou ton « non ».)_`;
}

export function isPendingEmailStale(pending: PendingInterviewEmail, now: Date): boolean {
  return now.getTime() - pending.createdAt.getTime() > PENDING_EMAIL_TTL_MS;
}

export function staleReply(pending: PendingInterviewEmail): string {
  const nom = pending.candidateName?.trim() || pending.to;
  return `_(J’ai laissé tomber l’email d’entretien pour ${nom} — il attendait depuis plus d’un jour. Rien n’est parti. Redemande-le-moi si tu en as encore besoin.)_`;
}

export async function confirmPendingEmail(
  deps: ConfirmPendingEmailDeps,
  pending: PendingInterviewEmail,
  clickerUserId: string | undefined,
): Promise<ConfirmOutcome> {
  if (!clickerUserId || clickerUserId !== pending.requesterUserId) {
    logger.warn('Envoi d’entretien refusé — le répondant n’est pas le demandeur');
    return { kind: 'not_yours', reply: NOT_YOURS_REPLY };
  }

  const now = (deps.now ?? (() => new Date()))();
  const parsed = parseInterviewSchedule(pending.startsAt, now);
  if (!parsed.ok) {
    return invite.expireInvite(deps, pending, parsed.reason);
  }

  const attached = await attachInterviewDocument(deps.attachment, pending);
  if (!attached.ok) {
    return { kind: 'failed', reply: attached.reply };
  }

  const taken = await deps.pending.clear(pending.conversationId);
  if (taken === 0) {
    logger.info('Email d’entretien déjà tranché — second « oui » ignoré');
    return { kind: 'already_settled', reply: ALREADY_SETTLED_REPLY };
  }

  const { email, eventId } = await invite.renderPendingEmail(
    pending,
    parsed.schedule,
    deps.calendar,
  );

  const failed = await invite.sendInvite(deps, pending, email, attached.files);
  if (failed) {
    return failed;
  }

  invite.logInterviewSent(pending, parsed.schedule);
  const reply = sentReply(pending, parsed.schedule.humanReadable);
  return { kind: 'sent', reply, calendarEventId: eventId };
}
