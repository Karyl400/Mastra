import { frenchShortLabel, DISPLAY_TIMEZONE } from '../../../../../shared/french-datetime';
import type { SentInterview } from '../../../domain/ports/sent-interview.repository';
import type { UpcomingInterviewLister } from '../../../domain/ports/upcoming-interview.lister';

export const MAX_UPCOMING_LINES = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export const NO_UPCOMING_REPLY = 'Je n’ai aucun entretien à venir enregistré à ton nom.';

function lineOf(interview: SentInterview): string {
  const name = interview.candidateName?.trim() || interview.to;
  const role = interview.position ? ` (${interview.position})` : '';
  const when = frenchShortLabel(interview.startsAt, DISPLAY_TIMEZONE);
  return `• *${name}*${role}, ${when} — ${interview.to}`;
}

export async function listUpcomingInterviews(
  deps: { readonly lister: UpcomingInterviewLister; readonly now?: () => Date },
  input: { userId: string; days: number },
): Promise<string> {
  const from = deps.now?.() ?? new Date();
  const to = new Date(from.getTime() + input.days * DAY_MS);
  const found = (await deps.lister.listUpcomingFor(input.userId, from, to)).slice(
    0,
    MAX_UPCOMING_LINES,
  );
  if (found.length === 0) {
    return NO_UPCOMING_REPLY;
  }
  return ['Voici tes entretiens à venir :', ...found.map(lineOf)].join('\n');
}
