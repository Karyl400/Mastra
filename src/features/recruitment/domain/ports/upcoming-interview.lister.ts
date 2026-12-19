import type { SentInterview } from './sent-interview.repository';

export interface UpcomingInterviewLister {
  listUpcomingFor(requesterUserId: string, from: Date, to: Date): Promise<readonly SentInterview[]>;
}

export function upcomingListerOf(
  repository: object | null | undefined,
): UpcomingInterviewLister | undefined {
  const candidate = repository as Partial<UpcomingInterviewLister> | null | undefined;
  return typeof candidate?.listUpcomingFor === 'function'
    ? (candidate as UpcomingInterviewLister)
    : undefined;
}
