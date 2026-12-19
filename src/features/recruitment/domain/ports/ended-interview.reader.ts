import type { SentInterview } from './sent-interview.repository';

export interface EndedInterviewReader {
  listStartedBetween(from: Date, to: Date): Promise<readonly SentInterview[]>;
}
