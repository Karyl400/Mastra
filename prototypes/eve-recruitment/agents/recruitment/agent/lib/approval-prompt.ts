import { buildInterviewEmail } from '../../../../vendor/src/features/recruitment/domain/services/interview-email';
import { parseInterviewSchedule } from '../../../../vendor/src/features/recruitment/domain/value-objects/interview-schedule';
import type { InterviewInput } from './interview-input';

export function approvalPrompt({ input }: { input: InterviewInput }): string {
  const parsed = parseInterviewSchedule(input.startsAt, new Date());
  if (!parsed.ok)
    return `Invitation à ${input.candidateEmail} : date non valide, cet envoi sera refusé.`;
  const { candidateName, position, location } = input;
  const email = buildInterviewEmail({
    candidateName,
    schedule: parsed.schedule,
    position,
    location,
  });
  return [
    `Envoyer cette invitation à ${input.candidateEmail} ?`,
    `Date : ${parsed.schedule.humanReadable}`,
    '',
    `Objet : ${email.subject}`,
    '',
    email.body,
  ].join('\n');
}
