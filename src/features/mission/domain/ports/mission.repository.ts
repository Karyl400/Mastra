import type { Mission, MissionOutcome } from '../entities/mission';

export type CancelVerdict = 'cancelled' | 'requested' | 'not_active' | 'not_found';

export interface MissionListFilter {
  requesterUserId?: string;
}

export interface MissionStore {
  save(mission: Mission): Promise<void>;
  findById(id: string): Promise<Mission | null>;
  list(filter: MissionListFilter, limit: number): Promise<Mission[]>;
  countCreatedSince(userId: string, since: Date): Promise<number>;
}

export interface MissionQueue {
  claimNext(now: Date): Promise<Mission | null>;
  finish(id: string, outcome: MissionOutcome, now: Date): Promise<boolean>;
  isCancelRequested(id: string): Promise<boolean>;
  hasActive(userId: string): Promise<boolean>;
}

export interface MissionControl {
  requestCancel(id: string, now: Date): Promise<CancelVerdict>;
  failStale(startedBefore: Date, now: Date): Promise<Mission[]>;
}
