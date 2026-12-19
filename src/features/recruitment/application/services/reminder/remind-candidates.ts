import { textEmailBody, type EmailBody } from '../../../../notification/domain/services/email-body';
import { logger } from '../../../../../shared/logger';
import type { InterviewReminderStore } from '../../../domain/ports/interview-reminder.repository';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import { checkInterviewLocation } from '../../../domain/services/interview-email';
import { isReminderDue, REMINDER_LOOKAHEAD_MS } from '../../../domain/services/reminder-due';
import { buildReminderEmail } from '../../../domain/services/reminder-email';
import { parseInterviewSchedule } from '../../../domain/value-objects/interview-schedule';

export interface RemindCandidatesDeps {
  readonly interviews: InterviewReminderStore;
  readonly sendEmail: (to: string, subject: string, body: EmailBody) => Promise<unknown>;
  readonly resolveContact: (requesterUserId: string) => Promise<string | undefined>;
  readonly now?: () => Date;
}

export interface RemindCandidatesReport {
  readonly reminded: number;
  readonly failed: number;
  readonly skipped: number;
}

type Outcome = keyof RemindCandidatesReport;

async function contactOf(deps: RemindCandidatesDeps, interview: SentInterview) {
  if (!interview.requesterUserId) {
    return undefined;
  }
  return deps.resolveContact(interview.requesterUserId).catch(() => undefined);
}

async function deliver(deps: RemindCandidatesDeps, interview: SentInterview, now: Date) {
  const parsed = parseInterviewSchedule(interview.startsAt.toISOString(), now);
  if (!parsed.ok || !checkInterviewLocation(interview.location ?? undefined).ok) {
    logger.warn('Rappel de candidat écarté — date ou lieu non valide');
    return 'skipped';
  }
  const email = buildReminderEmail({
    candidateName: interview.candidateName ?? undefined,
    schedule: parsed.schedule,
    position: interview.position ?? undefined,
    location: interview.location ?? undefined,
    replyTo: await contactOf(deps, interview),
  });
  await deps.sendEmail(interview.to, email.subject, textEmailBody(email.body));
  logger.info('Rappel d’entretien envoyé', { recipientDomain: interview.to.split('@')[1] });
  return 'reminded';
}

async function remindOne(deps: RemindCandidatesDeps, interview: SentInterview, now: Date) {
  if (!(await deps.interviews.claimReminder(interview.to, interview.startsAt, now))) {
    return 'skipped';
  }
  try {
    return await deliver(deps, interview, now);
  } catch (error) {
    logger.error('Rappel d’entretien non envoyé — la prise est rendue', { error: String(error) });
    await deps.interviews.releaseReminder(interview.to, interview.startsAt);
    return 'failed';
  }
}

export async function remindCandidates(
  deps: RemindCandidatesDeps,
): Promise<RemindCandidatesReport> {
  const now = deps.now?.() ?? new Date();
  const until = new Date(now.getTime() + REMINDER_LOOKAHEAD_MS);
  const upcoming = await deps.interviews.listUpcomingBetween(now, until);
  const report: Record<Outcome, number> = { reminded: 0, failed: 0, skipped: 0 };
  for (const interview of upcoming.filter((item) => isReminderDue(item, now))) {
    report[(await remindOne(deps, interview, now)) as Outcome] += 1;
  }
  return report;
}
