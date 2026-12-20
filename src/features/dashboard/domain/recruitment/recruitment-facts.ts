export const RECRUITMENT_WINDOW_DAYS = 30;

export const RECRUITMENT_HORIZON_DAYS = 14;

export interface DayCount {
  readonly day: string;
  readonly count: number;
}

export interface PositionCount {
  readonly position: string;
  readonly count: number;
}

export interface RecruitmentFacts {
  readonly upcoming: number;
  readonly next7Days: number;
  readonly sentInWindow: number;
  readonly reminderWanted: number;
  readonly reminded: number;
  readonly calendarLinked: number;
  readonly requesters: number;
  readonly pending: number;
  readonly feedbackAsked: number;
  readonly feedbackAnswered: number;
  readonly feedbackDeclined: number;
  readonly slotsOffered: number;
  readonly slotsBooked: number;
  readonly topPositions: readonly PositionCount[];
  readonly upcomingPerDay: readonly DayCount[];
  readonly unreadableTables: readonly string[];
}

export interface RecruitmentFactsRepository {
  readFacts(now: Date): Promise<RecruitmentFacts>;
}
