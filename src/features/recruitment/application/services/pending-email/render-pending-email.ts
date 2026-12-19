import { logger } from '../../../../../shared/logger';
import { buildInterviewEmail } from '../../../domain/services/interview-email';
import { createInterviewEvent, type InterviewCalendar } from '../calendar/google-calendar';
import type { PendingInterviewEmail } from '../../../domain/ports/pending-email.repository';
import type { InterviewSchedule } from '../../../domain/value-objects/interview-schedule';

export async function renderPendingEmail(
  pending: PendingInterviewEmail,
  schedule: InterviewSchedule,
  calendar?: InterviewCalendar,
) {
  const meetLink = await createInterviewEvent(calendar, {
    title: `Entretien — ${pending.candidateName ?? pending.to}`,
    startsAt: schedule.at,
    attendees: [pending.to, ...(pending.replyTo ? [pending.replyTo] : [])],
  });
  return buildInterviewEmail({
    candidateName: pending.candidateName ?? undefined,
    schedule,
    position: pending.position ?? undefined,
    location: pending.location ?? meetLink,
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
