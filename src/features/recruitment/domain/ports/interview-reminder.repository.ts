import type { SentInterview } from './sent-interview.repository';

export interface InterviewReminderStore {
  listUpcomingBetween(from: Date, to: Date): Promise<readonly SentInterview[]>;

  claimReminder(to: string, startsAt: Date, at: Date): Promise<boolean>;

  releaseReminder(to: string, startsAt: Date): Promise<void>;
}
