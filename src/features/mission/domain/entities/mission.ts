export const MISSION_STATUSES = ['queued', 'running', 'succeeded', 'failed', 'cancelled'] as const;

export type MissionStatus = (typeof MISSION_STATUSES)[number];

export interface Mission {
  id: string;
  requesterUserId: string;
  channel: string;
  threadTs: string | null;
  goal: string;
  accessLevel: string;
  status: MissionStatus;
  result: string | null;
  error: string | null;
  cancelRequested: boolean;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export type MissionOutcome =
  | { status: 'succeeded'; result: string }
  | { status: 'failed'; error: string }
  | { status: 'cancelled' };

export function isActiveMission(status: MissionStatus): boolean {
  return status === 'queued' || status === 'running';
}
