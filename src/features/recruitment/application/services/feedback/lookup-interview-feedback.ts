import type {
  InterviewFeedback,
  InterviewFeedbackArchive,
} from '../../../domain/ports/interview-feedback.repository';
import {
  FEEDBACK_NONE_FOUND,
  FEEDBACK_RETENTION_PHRASE,
} from '../../../domain/services/feedback-texts';
import { frenchDayLabel } from '../../../../../shared/french-datetime';

export const MAX_FEEDBACK_LINES = 5;

function lineOf(feedback: InterviewFeedback): string {
  const when = frenchDayLabel(feedback.startsAt);
  const what = feedback.status === 'answered' ? feedback.opinion : 'pas d’avis';
  return `• *${feedback.candidateName ?? 'Candidat'}* (${feedback.position ?? 'poste non précisé'}), ${when} : ${what}`;
}

export async function lookupInterviewFeedback(
  deps: { archive: Pick<InterviewFeedbackArchive, 'findByCandidateName'> },
  input: { name: string; userId: string; seesEveryone: boolean },
): Promise<string> {
  const found = await deps.archive.findByCandidateName(input.name);
  const visible = found
    .filter((row) => input.seesEveryone || row.requesterUserId === input.userId)
    .slice(0, MAX_FEEDBACK_LINES);
  if (visible.length === 0) {
    return FEEDBACK_NONE_FOUND;
  }
  return [
    `Voici les avis enregistrés (effacés ${FEEDBACK_RETENTION_PHRASE} après l’entretien) :`,
    ...visible.map(lineOf),
  ].join('\n');
}
