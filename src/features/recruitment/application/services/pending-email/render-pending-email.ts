import { logger } from '../../../../../shared/logger';
import { buildInterviewEmail } from '../../../domain/services/interview-email';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import type { InterviewSchedule } from '../../../domain/value-objects/interview-schedule';

export function renderPendingEmail(pending: PendingInterviewEmail, schedule: InterviewSchedule) {
  return buildInterviewEmail({
    candidateName: pending.candidateName ?? undefined,
    schedule,
    position: pending.position ?? undefined,
    location: pending.location ?? undefined,
    replyTo: pending.replyTo ?? undefined,
  });
}

export function logInterviewSent(
  pending: PendingInterviewEmail,
  schedule: InterviewSchedule,
): void {
  logger.info('Invitation d’entretien envoyée', {
    recipientDomain: pending.to.split('@')[1] ?? 'inconnu',
    when: schedule.at.toISOString(),
    hasPosition: Boolean(pending.position),
    hasLocation: Boolean(pending.location),
  });
}
