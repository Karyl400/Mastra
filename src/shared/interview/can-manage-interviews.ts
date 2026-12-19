import { readSlackContext } from '../slack-request-context';

const INTERVIEW_LEVELS: ReadonlySet<string> = new Set(['full', 'recruiter']);

export function canManageInterviews(requestContext: unknown): boolean {
  const context = readSlackContext(requestContext);
  if (!context) {
    return true;
  }
  return context.accessLevel !== undefined && INTERVIEW_LEVELS.has(context.accessLevel);
}
