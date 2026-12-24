import { isActiveMission, type Mission, type MissionOutcome } from '../../domain/entities/mission';
import type { MissionQueue } from '../../domain/ports/mission.repository';
import { replaceMission, type MissionBoard } from './in-memory-mission.board';

export class InMemoryMissionQueue implements MissionQueue {
  constructor(private readonly board: MissionBoard) {}

  async claimNext(now: Date): Promise<Mission | null> {
    const queued = this.board.items
      .filter((item) => item.status === 'queued')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const next = queued[0];
    if (!next) {
      return null;
    }
    const taken: Mission = { ...next, status: 'running', startedAt: now };
    replaceMission(this.board, taken);
    return taken;
  }

  async finish(id: string, outcome: MissionOutcome, now: Date): Promise<boolean> {
    const current = this.board.items.find((item) => item.id === id);
    if (!current || current.status !== 'running') {
      return false;
    }
    const result = outcome.status === 'succeeded' ? outcome.result : null;
    const error = outcome.status === 'failed' ? outcome.error : null;
    replaceMission(this.board, {
      ...current,
      status: outcome.status,
      result,
      error,
      finishedAt: now,
    });
    return true;
  }

  async isCancelRequested(id: string): Promise<boolean> {
    return this.board.items.find((item) => item.id === id)?.cancelRequested ?? false;
  }

  async hasActive(userId: string): Promise<boolean> {
    return this.board.items.some((i) => i.requesterUserId === userId && isActiveMission(i.status));
  }
}
