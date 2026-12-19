export const SENT_INTERVIEW_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export interface SentInterview {
  readonly to: string;
  readonly candidateName?: string | null;
  readonly startsAt: Date;
  readonly position?: string | null;
  readonly location?: string | null;
  readonly sentAt: Date;
  readonly requesterUserId?: string | null;
  readonly reminderWanted?: boolean;
  readonly remindedAt?: Date | null;
  readonly calendarEventId?: string | null;
}

export interface SentInterviewRepository {
  record(interview: SentInterview): Promise<void>;

  findUpcomingByEmail(to: string, now: Date): Promise<SentInterview | null>;

  forget(to: string, startsAt: Date): Promise<number>;

  pruneEndedBefore(cutoff: Date): Promise<number>;
}

type SentStore = Pick<SentInterviewRepository, 'record' | 'forget' | 'findUpcomingByEmail'>;

export function sentStoreOf(repository: object | null | undefined): SentStore | undefined {
  const candidate = repository as Partial<SentInterviewRepository> | null | undefined;
  const complete =
    typeof candidate?.record === 'function' &&
    typeof candidate.forget === 'function' &&
    typeof candidate.findUpcomingByEmail === 'function';
  return complete ? (candidate as SentStore) : undefined;
}
