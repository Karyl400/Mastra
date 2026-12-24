import type { Mission } from '../../domain/entities/mission';
import type { CancelVerdict, MissionControl } from '../../domain/ports/mission.repository';
import { replaceMission, type MissionBoard } from './in-memory-mission.board';

const STALE_MESSAGE = 'La mission a dépassé le délai maximal ou le service a redémarré.';

export class InMemoryMissionControl implements MissionControl {
  constructor(private readonly board: MissionBoard) {}

  async requestCancel(id: string, now: Date): Promise<CancelVerdict> {
    const current = this.board.items.find((item) => item.id === id);
    if (!current) {
      return 'not_found';
    }
    if (current.status === 'queued') {
      replaceMission(this.board, { ...current, status: 'cancelled', finishedAt: now });
      return 'cancelled';
    }
    if (current.status !== 'running') {
      return 'not_active';
    }
    replaceMission(this.board, { ...current, cancelRequested: true });
    return 'requested';
  }

  async failStale(startedBefore: Date, now: Date): Promise<Mission[]> {
    const failed: Mission[] = [];
    for (const item of [...this.board.items]) {
      if (item.status === 'running' && item.startedAt && item.startedAt < startedBefore) {
        const updated: Mission = {
          ...item,
          status: 'failed',
          error: STALE_MESSAGE,
          finishedAt: now,
        };
        replaceMission(this.board, updated);
        failed.push(updated);
      }
    }
    return failed;
  }
}
