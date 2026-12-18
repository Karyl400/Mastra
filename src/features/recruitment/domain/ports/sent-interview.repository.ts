export const SENT_INTERVIEW_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export interface SentInterview {
  readonly to: string;
  readonly candidateName?: string | null;
  readonly startsAt: Date;
  readonly position?: string | null;
  readonly location?: string | null;
  readonly sentAt: Date;
}

export interface SentInterviewRepository {
  record(interview: SentInterview): Promise<void>;

  findUpcomingByEmail(to: string, now: Date): Promise<SentInterview | null>;

  forget(to: string, startsAt: Date): Promise<number>;

  pruneEndedBefore(cutoff: Date): Promise<number>;
}
