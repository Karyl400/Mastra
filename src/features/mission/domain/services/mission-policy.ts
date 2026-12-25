export const MISSION_DAILY_LIMIT = 3;
export const MISSION_TIMEOUT_MS = 10 * 60_000;
export const MISSION_MAX_CONCURRENT = 2;
export const MISSION_GOAL_MAX_CHARS = 500;
export const MISSION_DAY_MS = 24 * 60 * 60_000;

export type MissionRefusal = 'empty_goal' | 'goal_too_long' | 'daily_limit' | 'already_active';

export interface AdmissionInput {
  goal: string;
  createdToday: number;
  hasActive: boolean;
}

export function admitMission(input: AdmissionInput): MissionRefusal | null {
  const goal = input.goal.trim();
  if (goal.length === 0) {
    return 'empty_goal';
  }
  if (goal.length > MISSION_GOAL_MAX_CHARS) {
    return 'goal_too_long';
  }
  if (input.hasActive) {
    return 'already_active';
  }
  if (input.createdToday >= MISSION_DAILY_LIMIT) {
    return 'daily_limit';
  }
  return null;
}

const ALLOWED_LEVELS: readonly string[] = ['full', 'recruiter'];

export function mayStartMission(level: string | undefined): boolean {
  return level !== undefined && ALLOWED_LEVELS.includes(level);
}
