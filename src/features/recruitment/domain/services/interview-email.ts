import type { InterviewSchedule } from '../value-objects/interview-schedule';

export const INTERVIEW_LINK_DOMAINS: readonly string[] = [
  'meet.google.com',
  'zoom.us',
  'teams.microsoft.com',
  'teams.live.com',
  'whereby.com',
  'kissohq.slack.com',
];

export const CANDIDATE_EMAIL_COMPANY = 'Kisso Industries';

export interface InterviewEmailInput {
  readonly candidateName?: string;
  readonly schedule: InterviewSchedule;
  readonly position?: string;
  readonly location?: string;
  readonly replyTo?: string;
}

export interface InterviewEmail {
  readonly subject: string;
  readonly body: string;
}

export function buildInterviewEmail(input: InterviewEmailInput): InterviewEmail {
  const subject = `Entretien ${CANDIDATE_EMAIL_COMPANY} - ${input.schedule.shortLabel}`;

  const name = input.candidateName?.trim();
  const lines: string[] = [name ? `Bonjour ${name},` : 'Bonjour,', ''];

  lines.push(
    input.position?.trim()
      ? `Nous avons le plaisir de vous convier à un entretien pour le poste de ${input.position.trim()}.`
      : `Nous avons le plaisir de vous convier à un entretien.`,
  );
  lines.push('');

  lines.push(`Date : ${input.schedule.humanReadable}`);
  if (input.location?.trim()) {
    lines.push(`Lieu : ${input.location.trim()}`);
  }

  if (input.replyTo?.trim()) {
    lines.push('');
    lines.push(`Merci de nous confirmer votre présence en écrivant à ${input.replyTo.trim()}.`);
  }

  lines.push('', 'À bientôt,', `L'équipe ${CANDIDATE_EMAIL_COMPANY}`);

  return { subject, body: lines.join('\n') };
}

export type LocationVerdict =
  { ok: true } | { ok: false; reason: 'link_domain_not_allowed'; host: string };

const SCHEME_LINK = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const BARE_LINK = /\b[\w.-]+\.[a-z]{2,}\/[^\s<>"']*/gi;

function isAllowedHost(host: string): boolean {
  return INTERVIEW_LINK_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function extractUrls(value: string): URL[] {
  const candidates = [...(value.match(SCHEME_LINK) ?? []), ...(value.match(BARE_LINK) ?? [])];
  return candidates.flatMap((candidate) => {
    try {
      return [new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`)];
    } catch {
      return [];
    }
  });
}

export function checkInterviewLocation(location: string | undefined): LocationVerdict {
  const value = location?.trim();
  if (!value) {
    return { ok: true };
  }
  for (const url of extractUrls(value)) {
    const host = url.hostname.toLowerCase();
    if (!isAllowedHost(host)) {
      return { ok: false, reason: 'link_domain_not_allowed', host };
    }
  }
  return { ok: true };
}
